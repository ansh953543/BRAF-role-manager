import 'dotenv/config';
import path from 'node:path';

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error('Missing required environment variable: ' + name);
  return value;
}

function optionalSnowflake(name) {
  const value = process.env[name]?.trim();
  if (!value) return null;
  if (!/^\\d{17,20}$/.test(value)) {
    throw new Error(name + ' must be a valid Discord snowflake ID.');
  }
  return value;
}

export const config = Object.freeze({
  token: required('DISCORD_TOKEN'),
  clientId: required('CLIENT_ID'),
  guildId: optionalSnowflake('GUILD_ID'),
  ownerId: optionalSnowflake('BOT_OWNER_ID'),
  databasePath: path.resolve(process.env.DATABASE_PATH?.trim() || './data/braf-role-manager.sqlite')
});

if (!/^\\d{17,20}$/.test(config.clientId)) {
  throw new Error('CLIENT_ID must be a valid Discord application ID.');
}
