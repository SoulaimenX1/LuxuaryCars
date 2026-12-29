// One-shot database preparation, safe to run at every start:
//   1. apply the pending TypeORM migrations;
//   2. load the car catalogue, only into a completely empty database;
//   3. create the first administrator, only when there is none;
//   4. give the API its own limited database account.
import { readFile } from 'node:fs/promises';

import argon2 from 'argon2';
import { Client } from 'pg';

import { secureDatabase } from '../scripts/secure-database.mjs';
import { loadSecrets } from './secrets.mjs';

// An existing PostgreSQL is used as it is: nothing is created or migrated.
if (process.env.DB_HOST !== 'db') {
  console.log(`Using the PostgreSQL server at ${process.env.DB_HOST}.`);
  process.exit(0);
}

loadSecrets();
const { default: dataSource } = await import('../dist/database/data-source.js');

const count = async (table) =>
  (await dataSource.query(`SELECT count(*)::int AS n FROM ${table}`))[0].n;

try {
  await dataSource.initialize();

  const applied = await dataSource.runMigrations({ transaction: 'each' });
  console.log(applied.length ? `Applied ${applied.length} migrations.` : 'Database schema is up to date.');

  if (process.env.SEED_CATALOG !== 'false') {
    const rows = (await count('vehicles')) + (await count('users')) + (await count('reservations'));
    if (rows === 0) {
      const sql = await readFile(new URL('../database/seed/catalog.sql', import.meta.url), 'utf8');
      await dataSource.transaction((manager) => manager.query(sql));
      console.log(`Loaded the catalogue: ${await count('vehicles')} cars.`);
    } else {
      console.log('Database already has data: catalogue left untouched.');
    }
  }

  const [{ n: admins }] = await dataSource.query(
    `SELECT count(*)::int AS n FROM users WHERE role = 'admin'`,
  );
  if (admins === 0) {
    const email = (process.env.ADMIN_EMAIL || 'admin@luxurycars.local').trim().toLowerCase();
    if (process.env.ADMIN_PASSWORD.length < 12) {
      throw new Error('ADMIN_PASSWORD must have at least 12 characters.');
    }
    await dataSource.query(
      `INSERT INTO users (email, password_hash, role, status, first_name, last_name)
       VALUES ($1, $2, 'admin', 'active', 'Site', 'Administrator')`,
      [email, await argon2.hash(process.env.ADMIN_PASSWORD)],
    );
    console.log(`Created the administrator account: ${email}`);
    console.log('Password:            docker compose run --rm admin-password');
    console.log('First sign-in code:  docker compose run --rm admin-code');
  }

  const owner = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 5432),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
  });
  await owner.connect();
  try {
    const tables = await secureDatabase(owner, { role: 'luxury_app', password: process.env.DB_APP_PASSWORD });
    console.log(`Limited database account ready, ${tables} tables protected.`);
  } finally {
    await owner.end();
  }
} catch (error) {
  console.error('Database setup failed:', error);
  process.exitCode = 1;
} finally {
  if (dataSource.isInitialized) await dataSource.destroy();
}
