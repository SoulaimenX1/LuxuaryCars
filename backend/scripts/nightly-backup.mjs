// ============================================================================
// Nightly database backup: dump, restore test, encryption, second copy.
//
//   node scripts/nightly-backup.mjs --dir=D:/backups --key=D:/keys/backup.key
//   node scripts/nightly-backup.mjs --decrypt=<file.pgdump.enc> --key=<key> --out=<file.pgdump>
//
// --copy=<folder>  second copy, on another disk or a synchronised folder
// --retain=30      number of backups kept in each folder
//
// The key is created on the first run. Without it a backup cannot be read:
// keep a copy of it away from this computer.
// ============================================================================
import 'dotenv/config';
import { execFileSync, spawnSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { Client, escapeIdentifier } from 'pg';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split(/=(.*)/s).slice(0, 2)));
const MAGIC = Buffer.from('LUXBK1');
const PATTERN = /^luxury-.*\.pgdump\.enc$/;

export function encrypt(data, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), body]);
}

export function decrypt(file, key) {
  if (!file.subarray(0, 6).equals(MAGIC)) throw new Error('Not an encrypted Luxury Cars backup.');
  const decipher = createDecipheriv('aes-256-gcm', key, file.subarray(6, 18));
  decipher.setAuthTag(file.subarray(18, 34));
  return Buffer.concat([decipher.update(file.subarray(34)), decipher.final()]);
}

function readKey(path, create) {
  if (!existsSync(path)) {
    if (!create) throw new Error(`Key not found: ${path}`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
    console.log(`Created the encryption key: ${path}`);
  }
  const key = Buffer.from(readFileSync(path, 'utf8').trim(), 'hex');
  if (key.length !== 32) throw new Error('The encryption key is damaged.');
  return key;
}

function pg(name) {
  for (const major of [18, 17, 16, 15]) {
    const path = `C:\\Program Files\\PostgreSQL\\${major}\\bin\\${name}.exe`;
    if (existsSync(path)) return path;
  }
  return name;
}

const env = process.env;
const server = [`--host=${env.DB_HOST}`, `--port=${env.DB_PORT ?? 5432}`, `--username=${env.DB_USERNAME}`];
const run = (name, list) =>
  execFileSync(pg(name), list, { env: { ...env, PGPASSWORD: env.DB_PASSWORD }, stdio: ['ignore', 'pipe', 'pipe'] });
const connect = async (database) => {
  const db = new Client({
    host: env.DB_HOST, port: Number(env.DB_PORT ?? 5432), user: env.DB_USERNAME, password: env.DB_PASSWORD, database,
  });
  await db.connect();
  return db;
};

async function rowCounts(database) {
  const db = await connect(database);
  try {
    const { rows } = await db.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`);
    const counts = {};
    for (const { tablename } of rows) {
      counts[tablename] = (await db.query(`SELECT count(*)::int AS n FROM public.${escapeIdentifier(tablename)}`)).rows[0].n;
    }
    return counts;
  } finally {
    await db.end();
  }
}

/**
 * Runs pg_restore. An old row pointing to a deleted record only prevents its
 * foreign key: the rows are there, so it is reported. Anything else fails.
 */
function restore(list) {
  const result = spawnSync(pg('pg_restore'), list, {
    env: { ...env, PGPASSWORD: env.DB_PASSWORD }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status === 0) return [];
  const errors = result.stderr.split(/\r?\n/).filter((line) => /error:/i.test(line));
  const links = errors.map((line) => line.match(/violates foreign key constraint "([^"]+)"/)?.[1]);
  if (!errors.length || links.some((link) => !link)) throw new Error(result.stderr.trim());
  return links;
}

/** Restore into a temporary database and compare it with the live one. */
async function restoreTest(dump) {
  const name = `luxury_restore_test_${Date.now()}`;
  const admin = await connect('postgres');
  try {
    await admin.query(`CREATE DATABASE ${escapeIdentifier(name)}`);
    try {
      const broken = restore([...server, '--no-owner', '--no-acl', `--dbname=${name}`, dump]);
      for (const link of broken) console.warn(`! Rows restored, but a link points to a deleted record: ${link}`);
      const restored = await rowCounts(name);
      const live = await rowCounts(env.DB_DATABASE);
      const tables = Object.keys(live);
      const missing = tables.filter((t) => !(t in restored));
      // The site keeps working meanwhile: only a table that came back empty is a failure.
      const empty = tables.filter((t) => live[t] > 0 && restored[t] === 0);
      if (!tables.length || missing.length || empty.length) {
        throw new Error(`Restore test failed. Missing: ${missing.join(', ') || '-'}. Empty: ${empty.join(', ') || '-'}.`);
      }
      return { tables: tables.length, rows: Object.values(restored).reduce((a, b) => a + b, 0) };
    } finally {
      await admin.query(`DROP DATABASE IF EXISTS ${escapeIdentifier(name)} WITH (FORCE)`);
    }
  } finally {
    await admin.end();
  }
}

function prune(folder, retain) {
  const files = readdirSync(folder).filter((f) => PATTERN.test(f)).sort();
  for (const file of files.slice(0, Math.max(0, files.length - retain))) unlinkSync(join(folder, file));
}

async function main() {
  if (!args.key) throw new Error('Missing --key=<file>');
  if (args.decrypt) {
    writeFileSync(resolve(args.out), decrypt(readFileSync(args.decrypt), readKey(args.key, false)));
    console.log(`Decrypted: ${resolve(args.out)}`);
    return;
  }
  if (!args.dir) throw new Error('Missing --dir=<folder>');
  const key = readKey(resolve(args.key), true);
  const folder = resolve(args.dir);
  const retain = Math.max(2, Number(args.retain) || 30);
  mkdirSync(folder, { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'luxury-backup-'));
  try {
    const dump = join(work, 'db.pgdump');
    run('pg_dump', ['--format=custom', '--no-owner', '--no-acl', ...server, `--file=${dump}`, env.DB_DATABASE]);
    const tested = await restoreTest(dump);
    const plain = readFileSync(dump);
    const name = `luxury-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.pgdump.enc`;
    const target = join(folder, name);
    writeFileSync(target, encrypt(plain, key), { mode: 0o600 });
    if (!decrypt(readFileSync(target), key).equals(plain)) throw new Error('The encrypted copy cannot be read back.');
    prune(folder, retain);
    if (args.copy) {
      mkdirSync(resolve(args.copy), { recursive: true });
      copyFileSync(target, join(resolve(args.copy), name));
      prune(resolve(args.copy), retain);
    }
    console.log(`✓ ${name}: restore tested (${tested.tables} tables, ${tested.rows} rows), encrypted.`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`✗ Backup failed: ${error.stderr?.toString().trim() || error.message}`);
  process.exitCode = 1;
});
