// ============================================================================
// PostgreSQL Custom Backup & Integrity Verification Script
//
// Creates a compressed custom-format dump (`pg_dump -Fc`) in backend/backups/
// (gitignored), validates its PGDMP signature, writes a .sha256 digest, and
// prunes older snapshots beyond `--retain=N` (default: 7).
//
// Usage (from backend/):
//   npm run db:backup
//   node scripts/backup-db.mjs --retain=14
//   node scripts/backup-db.mjs --verify-latest
//   npm run db:backup:verify
// ============================================================================

import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = dirname(fileURLToPath(import.meta.url));
const backendRoot = resolve(currentDir, '..');

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const clean = arg.replace(/^--/, '');
    const eq = clean.indexOf('=');
    return eq === -1 ? [clean, 'true'] : [clean.slice(0, eq), clean.slice(eq + 1)];
  }),
);

const retain = Math.max(1, Number.parseInt(args.retain ?? '7', 10) || 7);
const outDir = resolve(backendRoot, args['out-dir'] ?? 'backups');
const verifyOnly = args['verify-latest'] === 'true';

function resolvePgExecutable(binaryName) {
  const fromPath = spawnSync(binaryName, ['--version'], {
    encoding: 'utf8',
    shell: false,
  });
  if (fromPath.status === 0) {
    return binaryName;
  }

  for (const major of ['17', '16', '15', '14']) {
    const candidate = `C:\\Program Files\\PostgreSQL\\${major}\\bin\\${binaryName}.exe`;
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `${binaryName} executable not found on PATH or standard PostgreSQL directories.`,
  );
}

function sha256File(filePath) {
  const hash = createHash('sha256');
  hash.update(readFileSync(filePath));
  return hash.digest('hex');
}

function verifyArchiveToc(filePath) {
  const pgRestoreBin = resolvePgExecutable('pg_restore');
  const tocResult = spawnSync(pgRestoreBin, ['--list', filePath], {
    encoding: 'utf8',
    shell: false,
  });
  if (tocResult.status !== 0) {
    throw new Error(
      `pg_restore --list failed (${tocResult.status}): ${tocResult.stderr || tocResult.stdout}`,
    );
  }
  const tocEntries = (tocResult.stdout || '')
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.trimStart().startsWith(';'));
  if (tocEntries.length === 0) {
    throw new Error(`Archive TOC contains 0 restorable entries: ${filePath}`);
  }
  return tocEntries.length;
}

function verifyBackupFile(filePath) {
  const stats = statSync(filePath);
  if (stats.size < 64) {
    throw new Error(`Backup file is unexpectedly small (${stats.size} bytes): ${filePath}`);
  }

  const fd = openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(5);
    readSync(fd, header, 0, 5, 0);
    if (header.toString('ascii') !== 'PGDMP') {
      throw new Error(`Invalid custom dump signature in ${filePath}`);
    }
  } finally {
    closeSync(fd);
  }

  const digestPath = `${filePath}.sha256`;
  const actualHash = sha256File(filePath);
  if (existsSync(digestPath)) {
    const recordedHash = readFileSync(digestPath, 'utf8').trim().split(/\s+/)[0];
    if (recordedHash !== actualHash) {
      throw new Error(`SHA-256 mismatch for ${filePath}`);
    }
  }

  const tocEntries = verifyArchiveToc(filePath);
  return { sizeBytes: stats.size, sha256: actualHash, tocEntries };
}

if (verifyOnly) {
  if (!existsSync(outDir)) {
    throw new Error(`No backup directory found at ${outDir}`);
  }
  const dumps = readdirSync(outDir)
    .filter((f) => f.endsWith('.pgdump'))
    .sort()
    .reverse();
  if (dumps.length === 0) {
    throw new Error(`No .pgdump backups found in ${outDir}`);
  }
  const latestPath = join(outDir, dumps[0]);
  const info = verifyBackupFile(latestPath);
  console.log(
    `✓ Verified latest backup: ${dumps[0]} (${info.sizeBytes} bytes, tocEntries=${info.tocEntries}, sha256=${info.sha256})`,
  );
  process.exit(0);
}

for (const key of ['DB_HOST', 'DB_USERNAME', 'DB_PASSWORD', 'DB_DATABASE']) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

mkdirSync(outDir, { recursive: true });

const pgDumpBin = resolvePgExecutable('pg_dump');
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const dbName = process.env.DB_DATABASE;
const dumpFile = `${dbName}-${timestamp}.pgdump`;
const dumpPath = join(outDir, dumpFile);

const dumpResult = spawnSync(
  pgDumpBin,
  [
    '--format=custom',
    '--no-owner',
    '--no-acl',
    `--host=${process.env.DB_HOST}`,
    `--port=${process.env.DB_PORT ?? '5432'}`,
    `--username=${process.env.DB_USERNAME}`,
    `--file=${dumpPath}`,
    dbName,
  ],
  {
    encoding: 'utf8',
    shell: false,
    env: {
      ...process.env,
      PGPASSWORD: process.env.DB_PASSWORD,
    },
  },
);

if (dumpResult.status !== 0) {
  if (existsSync(dumpPath)) {
    unlinkSync(dumpPath);
  }
  throw new Error(
    `pg_dump failed (${dumpResult.status}): ${dumpResult.stderr || dumpResult.stdout}`,
  );
}

const info = verifyBackupFile(dumpPath);
const digestPath = `${dumpPath}.sha256`;
writeFileSync(digestPath, `${info.sha256}  ${dumpFile}\n`, 'utf8');

const existingDumps = readdirSync(outDir)
  .filter((name) => name.endsWith('.pgdump'))
  .sort();
let prunedCount = 0;
while (existingDumps.length > retain) {
  const oldest = existingDumps.shift();
  if (!oldest) break;
  const oldPath = join(outDir, oldest);
  const oldSha = `${oldPath}.sha256`;
  if (existsSync(oldPath)) unlinkSync(oldPath);
  if (existsSync(oldSha)) unlinkSync(oldSha);
  prunedCount += 1;
}

console.log(`✓ Backup written: backups/${dumpFile} (${info.sizeBytes} bytes, tocEntries=${info.tocEntries})`);
console.log(`✓ SHA-256 + pg_restore TOC verified: ${info.sha256}`);
if (prunedCount > 0) {
  console.log(`✓ Retention cleanup: removed ${prunedCount} backup(s) beyond retain=${retain}`);
}
console.log(
  `  Restore example: pg_restore --clean --if-exists --no-owner -d ${dbName} backups/${dumpFile}`,
);
