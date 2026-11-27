// ============================================================
// Out-of-Band / Break-Glass Admin MFA Recovery Utility
//
// Use ONLY when an administrator has permanently lost access
// to ALL registered Passkeys AND ALL unused Emergency Recovery Codes.
// Requires local shell & PostgreSQL credentials + explicit
// --confirm-out-of-band-identity-verified flag.
//
// Usage (from backend/):
//   node scripts/recover-admin-mfa.mjs --email admin@luxury.test --confirm-out-of-band-identity-verified
// ============================================================

import 'dotenv/config';

import argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import pg from 'pg';

const { Client } = pg;

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function parseArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return null;
  return process.argv[idx + 1] ?? null;
}

function hasFlag(flag) {
  return process.argv.includes(flag);
}

function generateRecoveryCode() {
  const bytes = randomBytes(16);
  let chars = '';
  for (let i = 0; i < 16; i++) {
    chars += ALPHABET[bytes[i] & 31];
  }
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-${chars.slice(12, 16)}`;
}

const rawEmail = parseArg('--email');
const confirmed = hasFlag('--confirm-out-of-band-identity-verified');
const operatorNote = parseArg('--ticket') ?? 'manual-break-glass-cli';

if (!rawEmail || !confirmed) {
  console.error(
    'Refused: manual break-glass recovery requires both --email <admin-email> and --confirm-out-of-band-identity-verified.',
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

  const userRes = await client.query(
    `SELECT id, email, role, status
     FROM users
     WHERE email = $1
     FOR UPDATE`,
    [email],
  );

  const user = userRes.rows[0];
  if (!user) {
    throw new Error(`No account found for ${email}`);
  }
  if (user.role !== 'admin' && user.role !== 'staff') {
    throw new Error(`Refused: ${email} is not an admin/staff account (role=${user.role})`);
  }
  if (user.status !== 'active') {
    throw new Error(`Refused: ${email} is not active (status=${user.status})`);
  }

  // Revoke existing sessions & elevations so recovered factor cannot coexist with stale sessions
  await client.query(
    `UPDATE refresh_tokens
     SET revoked_at = now()
     WHERE user_id = $1::uuid AND revoked_at IS NULL`,
    [user.id],
  );
  await client.query(
    `UPDATE admin_mfa_elevations
     SET revoked_at = now(),
         revoked_reason = 'manual_break_glass_recovery'
     WHERE user_id = $1::uuid AND revoked_at IS NULL`,
    [user.id],
  );

  // Invalidate prior unused recovery codes
  await client.query(
    `UPDATE mfa_recovery_codes
     SET revoked_at = now()
     WHERE user_id = $1::uuid AND used_at IS NULL AND revoked_at IS NULL`,
    [user.id],
  );

  const plaintextCodes = [];
  for (let i = 0; i < 10; i++) {
    const code = generateRecoveryCode();
    const hash = await argon2.hash(code, { type: argon2.argon2id });
    plaintextCodes.push(code);
    await client.query(
      `INSERT INTO mfa_recovery_codes (user_id, code_hash) VALUES ($1::uuid, $2)`,
      [user.id, hash],
    );
  }

  await client.query(
    `UPDATE users
     SET mfa_enrolled = true,
         mfa_recovery_regenerated_at = now()
     WHERE id = $1::uuid`,
    [user.id],
  );

  await client.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, new_values)
     VALUES ($1::uuid, 'RECOVERY_CODES_BOOTSTRAPPED', 'mfa_recovery_codes', $1::uuid, $2::jsonb)`,
    [
      user.id,
      JSON.stringify({
        method: 'manual_operator_cli',
        ticket: operatorNote,
        generatedCount: plaintextCodes.length,
      }),
    ],
  );

  await client.query('COMMIT');

  console.log(`\nBreak-glass recovery codes generated for ${user.email} (${user.id}).`);
  console.log('All existing sessions and active elevations were revoked.');
  console.log('Deliver these ONCE via secure encrypted channel; store offline only:\n');
  for (const [idx, code] of plaintextCodes.entries()) {
    console.log(`  ${String(idx + 1).padStart(2, ' ')}. ${code}`);
  }
  console.log('\nNext: Administrator logs in with Email + Password + one code ("Sign in with a recovery code"),');
  console.log('then opens Admin -> Settings -> Security to enroll a new Passkey and regenerate recovery codes.');
} catch (error) {
  await client.query('ROLLBACK');
  console.error(`Recovery failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
