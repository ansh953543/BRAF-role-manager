import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });
export const db = new Database(config.databasePath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec([
  "CREATE TABLE IF NOT EXISTS role_migrations (",
  " id TEXT PRIMARY KEY,",
  " guild_id TEXT NOT NULL,",
  " status TEXT NOT NULL CHECK (status IN ('preview', 'running', 'completed', 'failed', 'cancelled')),",
  " started_by TEXT NOT NULL,",
  " created_at TEXT NOT NULL,",
  " updated_at TEXT NOT NULL,",
  " summary_json TEXT NOT NULL DEFAULT '{}'",
  ")"
].join('\n'));

db.exec('CREATE INDEX IF NOT EXISTS idx_role_migrations_guild_created ON role_migrations (guild_id, created_at DESC)');

const latestMigration = db.prepare(
  'SELECT id, status, started_by, created_at, updated_at, summary_json FROM role_migrations WHERE guild_id = ? ORDER BY created_at DESC LIMIT 1'
);
const insertMigration = db.prepare(
  'INSERT INTO role_migrations (id, guild_id, status, started_by, created_at, updated_at, summary_json) VALUES (?, ?, ?, ?, ?, ?, ?)'
);
const selectMigration = db.prepare(
  'SELECT id, guild_id, status, started_by, created_at, updated_at, summary_json FROM role_migrations WHERE id = ? AND guild_id = ?'
);
const runningMigrations = db.prepare(
  "SELECT id, guild_id, started_by, created_at, updated_at, summary_json FROM role_migrations WHERE status = 'running'"
);
const updateMigrationStatement = db.prepare(
  'UPDATE role_migrations SET status = ?, updated_at = ?, summary_json = ? WHERE id = ? AND guild_id = ?'
);
const claimMigrationStatement = db.prepare(
  "UPDATE role_migrations SET status = 'running', updated_at = ? WHERE id = ? AND guild_id = ? AND started_by = ? AND status = 'preview'"
);

function decode(row) {
  if (!row) return null;
  let summary = {};
  try { summary = JSON.parse(row.summary_json); }
  catch { summary = { parseError: true }; }
  return { ...row, summary };
}

export function getLatestMigration(guildId) {
  return decode(latestMigration.get(guildId));
}

export function createMigration({ id, guildId, startedBy, summary }) {
  const now = new Date().toISOString();
  insertMigration.run(id, guildId, 'preview', startedBy, now, now, JSON.stringify(summary));
  return getMigration(id, guildId);
}

export function getMigration(id, guildId) {
  return decode(selectMigration.get(id, guildId));
}

export function claimMigration({ id, guildId, startedBy }) {
  const result = claimMigrationStatement.run(new Date().toISOString(), id, guildId, startedBy);
  return result.changes === 1;
}

export function updateMigration({ id, guildId, status, summary }) {
  updateMigrationStatement.run(status, new Date().toISOString(), JSON.stringify(summary), id, guildId);
  return getMigration(id, guildId);
}

export function markInterruptedMigrations() {
  const rows = runningMigrations.all();
  for (const row of rows) {
    const current = decode(row);
    const summary = {
      ...(current?.summary || {}),
      recovery_note: 'The bot restarted while this migration was running. The migration was marked failed. Run a new preview; already-assigned roles will be skipped.'
    };
    updateMigrationStatement.run('failed', new Date().toISOString(), JSON.stringify(summary), row.id, row.guild_id);
  }
  return rows.length;
}

export function closeDatabase() {
  if (db.open) db.close();
}

