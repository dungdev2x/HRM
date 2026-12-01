/**
 * Cong cu chay migration cho HRM.
 *
 *   npm run db:migrate               -> chay cac migration chua chay
 *   npm run db:rollback              -> hoan tac batch gan nhat
 *   npm run db:rollback -- --all     -> hoan tac toan bo
 *   npm run db:status                -> xem trang thai
 *   npm run db:fresh                 -> xoa toan bo bang va chay lai tu dau
 *   npm run db:make -- ten_migration -> tao file migration moi
 *   npm run db:migrate -- --only=028_ten   -> chi chay 1 migration (dung khi phat trien song song)
 *   npm run db:rollback -- --only=028_ten  -> chi hoan tac 1 migration
 */
import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Connection, RowDataPacket } from 'mysql2/promise';
import { createConnection, readDbConfig } from './connection';
import type { Migration, MigrationRecord } from './types';

const MIGRATIONS_DIR = path.join(process.cwd(), 'database', 'migrations');

interface MigrationFile {
  name: string;
  migration: Migration;
}

async function ensureMigrationTable(conn: Connection): Promise<void> {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS migrations (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL UNIQUE,
      batch INT UNSIGNED NOT NULL,
      executed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

async function loadMigrationFiles(): Promise<MigrationFile[]> {
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => /^\d+_.+\.ts$/.test(f)).sort();
  const result: MigrationFile[] = [];
  for (const file of files) {
    const mod = (await import(pathToFileURL(path.join(MIGRATIONS_DIR, file)).href)) as {
      default: Migration;
    };
    result.push({ name: file.replace(/\.ts$/, ''), migration: mod.default });
  }
  return result;
}

async function getExecuted(conn: Connection): Promise<MigrationRecord[]> {
  const [rows] = await conn.query<(MigrationRecord & RowDataPacket)[]>(
    'SELECT id, name, batch, executed_at FROM migrations ORDER BY id ASC',
  );
  return rows;
}

async function runStatements(conn: Connection, statements: string[]): Promise<void> {
  for (const sql of statements) {
    await conn.query(sql);
  }
}

async function migrateUp(conn: Connection, only?: string): Promise<void> {
  const files = await loadMigrationFiles();
  const executed = new Set((await getExecuted(conn)).map((m) => m.name));
  const pending = files.filter((f) => !executed.has(f.name) && (!only || f.name === only));
  if (pending.length === 0) {
    console.log('Khong co migration nao can chay.');
    return;
  }
  const [batchRows] = await conn.query<RowDataPacket[]>(
    'SELECT COALESCE(MAX(batch), 0) AS b FROM migrations',
  );
  const batch = Number(batchRows[0].b) + 1;
  for (const file of pending) {
    process.stdout.write(`-> ${file.name} ... `);
    try {
      await runStatements(conn, file.migration.up);
      await conn.query('INSERT INTO migrations (name, batch) VALUES (?, ?)', [file.name, batch]);
      console.log('OK');
    } catch (err) {
      console.log('LOI');
      throw err;
    }
  }
  console.log(`Da chay ${pending.length} migration (batch ${batch}).`);
}

async function migrateDown(conn: Connection, all: boolean, only?: string): Promise<void> {
  const files = new Map((await loadMigrationFiles()).map((f) => [f.name, f.migration]));
  const executed = await getExecuted(conn);
  if (executed.length === 0) {
    console.log('Khong co migration nao de rollback.');
    return;
  }
  const lastBatch = Math.max(...executed.map((m) => m.batch));
  const targets = executed.filter((m) => (only ? m.name === only : all || m.batch === lastBatch)).reverse();
  for (const record of targets) {
    const migration = files.get(record.name);
    if (!migration) throw new Error(`Khong tim thay file migration: ${record.name}`);
    process.stdout.write(`<- ${record.name} ... `);
    await runStatements(conn, migration.down);
    await conn.query('DELETE FROM migrations WHERE id = ?', [record.id]);
    console.log('OK');
  }
}

async function status(conn: Connection): Promise<void> {
  const files = await loadMigrationFiles();
  const executed = new Map((await getExecuted(conn)).map((m) => [m.name, m]));
  console.table(
    files.map((f) => {
      const rec = executed.get(f.name);
      return {
        migration: f.name,
        description: f.migration.description,
        status: rec ? `Da chay (batch ${rec.batch})` : 'Chua chay',
      };
    }),
  );
}

async function fresh(conn: Connection): Promise<void> {
  const { database } = readDbConfig();
  const [tables] = await conn.query<RowDataPacket[]>(
    'SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?',
    [database],
  );
  await conn.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const row of tables) {
    await conn.query(`DROP TABLE IF EXISTS \`${String(row.t)}\``);
  }
  await conn.query('SET FOREIGN_KEY_CHECKS = 1');
  console.log(`Da xoa ${tables.length} bang.`);
  await ensureMigrationTable(conn);
  await migrateUp(conn);
}

async function make(name: string | undefined): Promise<void> {
  if (!name) throw new Error('Thieu ten migration. Vi du: npm run db:make -- add_column_x');
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => /^\d+_/.test(f)).sort();
  const last = files.length ? parseInt(files[files.length - 1].split('_')[0], 10) : 0;
  const prefix = String(last + 1).padStart(3, '0');
  const file = path.join(MIGRATIONS_DIR, `${prefix}_${name}.ts`);
  const tick = '`';
  const template = [
    "import type { Migration } from '../types';",
    '',
    'const migration: Migration = {',
    `  description: '${name}',`,
    `  up: [${tick}${tick}],`,
    `  down: [${tick}${tick}],`,
    '};',
    '',
    'export default migration;',
    '',
  ].join('\n');
  await writeFile(file, template);
  console.log(`Da tao ${file}`);
}

async function main(): Promise<void> {
  const [command = 'up', ...rest] = process.argv.slice(2);
  if (command === 'make') {
    await make(rest[0]);
    return;
  }
  const only = rest.find((a) => a.startsWith('--only='))?.slice('--only='.length);
  const conn = await createConnection();
  try {
    await ensureMigrationTable(conn);
    switch (command) {
      case 'up':
        await migrateUp(conn, only);
        break;
      case 'down':
        await migrateDown(conn, rest.includes('--all'), only);
        break;
      case 'status':
        await status(conn);
        break;
      case 'fresh':
        await fresh(conn);
        break;
      default:
        throw new Error(`Lenh khong hop le: ${command}`);
    }
  } finally {
    await conn.end();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
