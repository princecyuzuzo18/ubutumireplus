import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.ts';
import { execRaw, execute, query, queryOne } from './db.ts';

export async function runMigrations(): Promise<void> {
  const schema001 =
    env.dbDriver === 'mariadb'
      ? path.resolve(process.cwd(), 'server', 'migrations', 'mariadb', '001_schema.sql')
      : path.resolve(process.cwd(), 'server', 'migrations', '001_schema_sqlite.sql');

  await execRaw(fs.readFileSync(schema001, 'utf-8'));
  const has001 = await queryOne<{ id: number }>(
    'SELECT id FROM migrations_history WHERE name = ?',
    ['001_schema'],
  );
  if (!has001) {
    await execute('INSERT INTO migrations_history (name) VALUES (?)', ['001_schema']);
  }

  const has002 = await queryOne<{ id: number }>(
    'SELECT id FROM migrations_history WHERE name = ?',
    ['002_rsvp_upgrade'],
  );
  if (!has002) {
    const schema002 =
      env.dbDriver === 'mariadb'
        ? path.resolve(process.cwd(), 'server', 'migrations', 'mariadb', '002_rsvp_upgrade.sql')
        : path.resolve(process.cwd(), 'server', 'migrations', '002_rsvp_upgrade_sqlite.sql');
    await execRaw(fs.readFileSync(schema002, 'utf-8'));
    await execute('INSERT INTO migrations_history (name) VALUES (?)', ['002_rsvp_upgrade']);
  }

  const has003 = await queryOne<{ id: number }>(
    'SELECT id FROM migrations_history WHERE name = ?',
    ['003_categories_upgrade'],
  );
  if (!has003) {
    const schema003 =
      env.dbDriver === 'mariadb'
        ? path.resolve(process.cwd(), 'server', 'migrations', 'mariadb', '003_categories_upgrade.sql')
        : path.resolve(process.cwd(), 'server', 'migrations', '003_categories_upgrade_sqlite.sql');
    await execRaw(fs.readFileSync(schema003, 'utf-8'));
    await execute('INSERT INTO migrations_history (name) VALUES (?)', ['003_categories_upgrade']);
  }

  const has004 = await queryOne<{ id: number }>(
    'SELECT id FROM migrations_history WHERE name = ?',
    ['004_two_factor'],
  );
  if (!has004) {
    const schema004 =
      env.dbDriver === 'mariadb'
        ? path.resolve(process.cwd(), 'server', 'migrations', 'mariadb', '004_two_factor.sql')
        : path.resolve(process.cwd(), 'server', 'migrations', '004_two_factor_sqlite.sql');
    await execRaw(fs.readFileSync(schema004, 'utf-8'));
    await execute('INSERT INTO migrations_history (name) VALUES (?)', ['004_two_factor']);
  }

  await applyMigration('005_event_websites', '005_event_websites.sql', '005_event_websites_sqlite.sql');
  await applyMigration('006_planning', '006_planning.sql', '006_planning_sqlite.sql');
  await applyMigration('007_marketplace_upgrade', '007_marketplace_upgrade.sql', '007_marketplace_upgrade_sqlite.sql');
  await applyMigration('008_event_team', '008_event_team.sql', '008_event_team_sqlite.sql');
  await applyMigration('009_notifications', '009_notifications.sql', '009_notifications_sqlite.sql');
  await applyMigration('010_service_marketplace', '010_service_marketplace.sql', '010_service_marketplace_sqlite.sql');
  await applyMigration('011_gallery_gifts', '011_gallery_gifts.sql', '011_gallery_gifts_sqlite.sql');
  await applyMigration('012_digital_tickets', '012_digital_tickets.sql', '012_digital_tickets_sqlite.sql');
  await applyMigration('013_reminders', '013_reminders.sql', '013_reminders_sqlite.sql');
  await applyMigration('014_template_frames', '014_template_frames.sql', '014_template_frames_sqlite.sql');
  await upgradeMarketplaceColumns();
}

/**
 * Idempotently adds columns introduced by the marketplace upgrade. Older
 * installations keep their existing rows while new installations get the
 * columns up front. Both supported engines are handled here because SQLite
 * does not accept "ADD COLUMN IF NOT EXISTS".
 */
async function upgradeMarketplaceColumns(): Promise<void> {
  const isMariaDb = env.dbDriver === 'mariadb';
  const templateColumns: Array<[string, string]> = [
    ['collection_slug', isMariaDb ? 'VARCHAR(100) NULL' : 'TEXT'],
    ['style', isMariaDb ? "VARCHAR(60) NOT NULL DEFAULT 'classic'" : "TEXT NOT NULL DEFAULT 'classic'"],
    ['design_variant', isMariaDb ? 'VARCHAR(80) NULL' : 'TEXT'],
    ['usage_count', isMariaDb ? 'INT NOT NULL DEFAULT 0' : 'INTEGER NOT NULL DEFAULT 0'],
    ['sort_order', isMariaDb ? 'INT NOT NULL DEFAULT 0' : 'INTEGER NOT NULL DEFAULT 0'],
    ['created_by', isMariaDb ? 'BIGINT UNSIGNED NULL' : 'INTEGER'],
    ['updated_by', isMariaDb ? 'BIGINT UNSIGNED NULL' : 'INTEGER'],
  ];
  for (const [name, definition] of templateColumns) {
    await addColumnIfMissing('templates', name, definition);
  }
  await addColumnIfMissing('invitation_designs', 'schema_version', isMariaDb ? 'INT NOT NULL DEFAULT 1' : 'INTEGER NOT NULL DEFAULT 1');
  await addColumnIfMissing('invitation_designs', 'name', isMariaDb ? 'VARCHAR(150) NULL' : 'TEXT');
}

async function addColumnIfMissing(table: string, column: string, definition: string): Promise<void> {
  if (await columnExists(table, column)) return;
  await execRaw(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  // SQLite defaults are applied to existing rows by ALTER TABLE; MariaDB too.
}

async function columnExists(table: string, column: string): Promise<boolean> {
  if (env.dbDriver === 'mariadb') {
    const row = await queryOne<{ c: number }>(
      'SELECT COUNT(*) AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      [table, column],
    );
    return Number(row?.c || 0) > 0;
  }
  try {
    const rows = await query<{ name: string }>(`PRAGMA table_info(${table})`);
    return rows.some((row) => row.name === column);
  } catch {
    return false;
  }
}

async function applyMigration(name: string, mariadbFile: string, sqliteFile: string): Promise<void> {
  const has = await queryOne<{ id: number }>('SELECT id FROM migrations_history WHERE name = ?', [name]);
  if (has) return;
  const file =
    env.dbDriver === 'mariadb'
      ? path.resolve(process.cwd(), 'server', 'migrations', 'mariadb', mariadbFile)
      : path.resolve(process.cwd(), 'server', 'migrations', sqliteFile);
  await execRaw(fs.readFileSync(file, 'utf-8'));
  await execute('INSERT INTO migrations_history (name) VALUES (?)', [name]);
}
