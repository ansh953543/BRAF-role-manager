import { config } from './config.js';
const ROWIFI_BASE = 'https://api.rowifi.xyz/v3';
const ROBLOX_BASE = 'https://apis.roblox.com/cloud/v2';

export class VerificationError extends Error {
  constructor(message, code = 'verification_error') { super(message); this.name = 'VerificationError'; this.code = code; }
}

async function requestJson(url, options, serviceName) {
  let response;
  try { response = await fetch(url, { ...options, signal: AbortSignal.timeout(10000) }); }
  catch { throw new VerificationError(serviceName + ' could not be reached. No roles were changed.', 'network'); }
  const bodyText = await response.text();
  let body = null;
  if (bodyText) { try { body = JSON.parse(bodyText); } catch { throw new VerificationError(serviceName + ' returned an unreadable response. No roles were changed.', 'bad_response'); } }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new VerificationError(serviceName + ' denied the request (HTTP ' + response.status + '). Check API key permissions. No roles were changed.', 'permission');
    if (response.status === 404 && serviceName === 'RoWifi') throw new VerificationError('RoWifi has no linked Roblox account for your Discord account. Link it with RoWifi first, then try again.', 'not_linked');
    if (response.status === 429) throw new VerificationError(serviceName + ' rate limit reached. Try again later. No roles were changed.', 'rate_limit');
    throw new VerificationError(serviceName + ' returned HTTP ' + response.status + '. No roles were changed.', 'http_error');
  }
  return body;
}

export async function verifyDiscordMember(discordId) {
  if (!config.rowifiApiKey || !config.robloxOpenCloudApiKey) throw new VerificationError('Both RoWifi and Roblox Open Cloud API keys are required.', 'not_configured');
  if (!/^\\d{17,20}$/.test(discordId)) throw new VerificationError('Invalid Discord member ID.', 'invalid_id');
  if (!/^\\d+$/.test(config.robloxGroupId)) throw new VerificationError('ROBLOX_GROUP_ID must contain digits only.', 'invalid_config');
  const rowifiUrl = ROWIFI_BASE + '/guilds/' + encodeURIComponent(config.guildId) + '/members/' + encodeURIComponent(discordId);
  const linked = await requestJson(rowifiUrl, { method: 'GET', headers: { Authorization: 'Bot ' + config.rowifiApiKey, Accept: 'application/json' } }, 'RoWifi');
  if (!linked || String(linked.discord_id) !== discordId || String(linked.guild_id) !== config.guildId) throw new VerificationError('RoWifi returned account data that did not match this Discord server/member. No roles were changed.', 'identity_mismatch');
  const robloxId = String(linked.roblox_id ?? '');
  if (!/^\\d+$/.test(robloxId)) throw new VerificationError('RoWifi did not return a valid linked Roblox account. No roles were changed.', 'not_linked');
  const url = new URL(ROBLOX_BASE + '/groups/' + encodeURIComponent(config.robloxGroupId) + '/memberships');
  url.searchParams.set('maxPageSize', '10');
  url.searchParams.set('filter', "user == 'users/" + robloxId + "'");
  const membership = await requestJson(url.toString(), { method: 'GET', headers: { 'x-api-key': config.robloxOpenCloudApiKey, Accept: 'application/json' } }, 'Roblox Open Cloud');
  if (!membership || !Array.isArray(membership.groupMemberships)) throw new VerificationError('Roblox Open Cloud returned an unexpected membership response. No roles were changed.', 'bad_response');
  const isMember = membership.groupMemberships.some(item => item && item.user === 'users/' + robloxId && typeof item.path === 'string' && item.path.startsWith('groups/' + config.robloxGroupId + '/memberships/'));
  return { isMember, robloxId };
}
