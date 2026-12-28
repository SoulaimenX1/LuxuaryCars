// Secrets for the Docker stack.
//
// Nothing secret lives in the repository or in docker-compose.yml. Any value
// left empty in .env is generated once and kept in the "secrets" volume.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = process.env.SECRETS_DIR ?? '/run/app-secrets';

const NAMES = {
  DB_PASSWORD: 'db_password',
  JWT_SECRET: 'jwt_secret',
  EMAIL_OUTBOX_ENCRYPTION_KEY: 'email_outbox_key',
  STRIPE_WEBHOOK_SECRET: 'stripe_webhook_secret',
  ADMIN_PASSWORD: 'admin_password',
};

/** Create the missing files. Existing ones are never replaced. */
export function createSecrets() {
  mkdirSync(DIR, { recursive: true });
  for (const [name, file] of Object.entries(NAMES)) {
    const path = join(DIR, file);
    if (existsSync(path)) continue;
    const value = process.env[name]?.trim() || randomBytes(name === 'ADMIN_PASSWORD' ? 15 : 48).toString('base64url');
    // Readable by the postgres and node users of the containers that mount it.
    writeFileSync(path, value, { mode: 0o444 });
    console.log(`Created ${name}`);
  }
}

/** Fill process.env from the files. A value set in .env wins, except the
 *  database password: PostgreSQL keeps the one it was first created with. */
export function loadSecrets() {
  for (const [name, file] of Object.entries(NAMES)) {
    const path = join(DIR, file);
    if (!existsSync(path)) continue;
    // An external PostgreSQL (PC_DB_HOST) has its own password.
    const dockerDb = name === 'DB_PASSWORD' && process.env.DB_HOST === 'db';
    if (!dockerDb && process.env[name]?.trim()) continue;
    process.env[name] = readFileSync(path, 'utf8').trim();
  }
}

if (process.argv.includes('--create')) createSecrets();
