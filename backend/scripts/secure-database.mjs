// ============================================================================
// Least-privilege database access + Row-Level Security.
//
// Creates (or updates) the role used by the application. It can read and write
// rows, but it is not a superuser and cannot create, change or drop anything.
// RLS is then enabled on every table: only that role and the owner see rows, so
// any other account opened on this server later gets nothing by default.
// Which customer may see which booking stays enforced by the backend.
//
// Safe to run again after every migration. Run it with the OWNER account:
//   DB_APP_PASSWORD=... node scripts/secure-database.mjs
// ============================================================================
import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import { Client, escapeIdentifier, escapeLiteral } from 'pg';

export async function secureDatabase(db, { role, password }) {
  if (!password || password.length < 24) {
    throw new Error('DB_APP_PASSWORD must have at least 24 characters.');
  }
  const { rows: [me] } = await db.query('SELECT current_user AS name, current_database() AS database');
  if (me.name === role) throw new Error('Run this script with the owner account, not the application role.');
  const app = escapeIdentifier(role);

  await db.query('BEGIN');
  try {
    const { rowCount } = await db.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role]);
    await db.query(
      `${rowCount ? 'ALTER' : 'CREATE'} ROLE ${app} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ${escapeLiteral(password)}`,
    );
    await db.query(`GRANT CONNECT ON DATABASE ${escapeIdentifier(me.database)} TO ${app}`);
    await db.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC');
    await db.query(`GRANT USAGE ON SCHEMA public TO ${app}`);
    await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${app}`);
    await db.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${app}`);

    const { rows: tables } = await db.query(
      `SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') ORDER BY 1`,
    );
    for (const { name } of tables) {
      const table = `public.${escapeIdentifier(name)}`;
      await db.query(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
      await db.query(`DROP POLICY IF EXISTS application_access ON ${table}`);
      await db.query(`CREATE POLICY application_access ON ${table} TO ${app} USING (true) WITH CHECK (true)`);
    }
    await db.query('COMMIT');
    return tables.length;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const role = process.env.DB_APP_USERNAME || 'luxury_app';
  const db = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 5432),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
  });
  await db.connect();
  try {
    const count = await secureDatabase(db, { role, password: process.env.DB_APP_PASSWORD });
    console.log(`✓ Role "${role}" ready, row-level security enabled on ${count} tables.`);
  } finally {
    await db.end();
  }
}
