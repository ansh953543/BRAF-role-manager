import 'dotenv/config';
import path from 'node:path';

const DEFAULT_CLIENT_ID = '1586742881413111900';
const DEFAULT_GUILD_ID = '1521789365326446715';
const DEFAULT_OWNER_ID = '1365910249239740518';

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error('Missing required environment variable: ' + name);
  return value;
}
function optional(name) { return process.env[name]?.trim() || null; }
function snowflake(name, fallback) {
  const value = process.env[name]?.trim() || fallback;
  if (!/^\\d{17,20}$/.test(value)) throw new Error(name + ' must be a valid Discord snowflake ID.');
  return value;
}
export const config = Object.freeze({
  token: required('DISCORD_TOKEN'),
  clientId: snowflake('CLIENT_ID', DEFAULT_CLIENT_ID),
  guildId: snowflake('GUILD_ID', DEFAULT_GUILD_ID),
  ownerId: snowflake('BOT_OWNER_ID', DEFAULT_OWNER_ID),
  databasePath: path.resolve(process.env.DATABASE_PATH?.trim() || './data/braf-role-manager.sqlite'),
  rowifiApiKey: optional('ROWIFI_API_KEY'),
  robloxOpenCloudApiKey: optional('ROBLOX_OPEN_CLOUD_API_KEY'),
  robloxGroupId: process.env.ROBLOX_GROUP_ID?.trim() || '14839702'
});
