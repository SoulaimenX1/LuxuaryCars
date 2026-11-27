// ============================================================
// Out-of-Band Trusted Administrator Security Enrollment CLI
//
// Issues a short-lived, single-use enrollment token bound strictly
// to a specific administrator account after out-of-band identity
// verification. Required for State C (ADMIN_SECURITY_SETUP_REQUIRED)
// when an admin has neither a Passkey nor Recovery Codes.
//
// Usage (from backend/):
//   node scripts/issue-admin-enrollment.mjs --email admin@luxury.test --verified-by "ticket-123" --confirm-identity-verified
// ============================================================

import 'dotenv/config';

import { createHash, randomBytes } from 'node:crypto';
import pg from 'pg';

const { Client } = pg;

function parseArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return null;
  return process.argv[idx + 1] ?? null;
}

const rawEmail = parseArg('--email');
const verifiedBy = parseArg('--verified-by') ?? 'out-of-band-operator';
const confirmed = process.argv.includes('--confirm-identity-verified');

if (!rawEmail || !confirmed) {
  console.error(
    'Refused: requires both --email <admin-email> and --confirm-identity-verified.',
  );
  process.exit(1);
}

for (const key of ['DB_HOST', 'DB_USERNAME', 'DB_PASSWORD', 'DB_DATABASE']) {
  if (!process.env[key]) {
    console.error(`Missing environment variable: ${key}`);
    process.exit(1);
  }
}

const email = rawEmail.trim().toLowerCase();
const rawToken = `ENR-${randomBytes(4).toString('hex').toUpperCase()}-${randomBytes(4).toString('hex').toUpperCase()}-${randomBytes(4).toString('hex').toUpperCase()}`;
const tokenHash = createHash('sha256').update(rawToken).digest('hex');

const client = new Client({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
});

await client.connect();

try {
  await client.query('BEGIN');

  const res = await client.query(
    `SELECT id, email, role, status FROM users WHERE email = $1 FOR UPDATE`,
    [email],
  );
  const user = res.rows[0];
  if (!user) throw new Error(`Account not found: ${email}`);
  if (user.role !== 'admin' && user.role !== 'staff') {
    throw new Error(`Refused: ${email} is not admin/staff (role=${user.role})`);
  }
  if (user.status !== 'active') {
    throw new Error(`Refused: ${email} is inactive (status=${user.status})`);
  }

  await client.query(
    `INSERT INTO admin_security_enrollments (user_id, token_hash, verification_note, expires_at)
     VALUES ($1::uuid, $2, $3, now() + interval '30 minutes')`,
    [user.id, tokenHash, verifiedBy.slice(0, 200)],
  );

  await client.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, new_values)
     VALUES ($1::uuid, 'ADMIN_ENROLLMENT_ISSUED', 'admin_security_enrollment', $1::uuid, $2::jsonb)`,
    [user.id, JSON.stringify({ method: 'operator_cli', note: verifiedBy })],
  );

  await client.query('COMMIT');

  console.log(`\nSingle-use enrollment token for ${user.email} (valid 30 minutes):`);
  console.log(`\n  ${rawToken}\n`);
  console.log('The administrator must sign in via Email+Password, skip to dashboard / open Security Center,');
  console.log('and activate this token to generate recovery codes and enroll their Passkey.');
} catch (error) {
  await client.query('ROLLBACK');
  console.error(`Failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
