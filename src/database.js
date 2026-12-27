import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });

export const db = new Database(config.databasePath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec([
  'CREATE TABLE IF NOT EXISTS role_migrations (',
  ' id TEXT PRIMARY KEY,',
  ' guild_id TEXT NOT NULL,',
  ' status TEXT NOT NULL CHECK (status IN (''preview'', ''running'', ''completed'', ''failed'', ''cancelled'')),',
  ' started_by TEXT NOT NULL,',
  ' created_at TEXT NOT NULL,',
  ' updated_at TEXT NOT NULL,',
  ' summary_json TEXT NOT NULL DEFAULT ''{}''',
  ')',
].join(''));

db.exec('CREATE INDEX IF NOT EXISTS idx_role_migrations_guild_created ON role_migrations (guild_id, created_at DESC)');

const latestMigration = db.prepare(
  'SELECT id, status, started_by, created_at, updated_at, summary_json FROM role_migrations WHERE guild_id = ? ORDER BY created_at DESC LIMIT 1'
);

export function getLatestMigration(guildId) {
  const row = latestMigration.get(guildId);
  if (!row) return null;
  let summary = {};
  try { summary = JSON.parse(row.summary_json); }
  catch { summary = { parseError: true }; }
  return { ...row, summary };
}

export function closeDatabase() {
  if (db.open) db.close();
}
