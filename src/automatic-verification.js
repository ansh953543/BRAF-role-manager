import { config } from './config.js';
import { verifyDiscordMember, VerificationError } from './verification.js';

const VERIFIED_ROLE_NAME = 'Roblox Verified';
const UNVERIFIED_ROLE_NAME = 'Unverified';
const MEMBERSHIP_CHECK_INTERVAL_MS = 45_000;
const EXEMPT_USER_IDS = new Set([
  '1488618038638153821',
]);
const queued = new Map();
let queueTail = Promise.resolve();
let initialScanStarted = false;
let membershipMonitorStarted = false;
let membershipScanRunning = false;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function uniqueRole(guild, name) {
  const matches = guild.roles.cache.filter(role => role.name === name);
  if (matches.size !== 1) {
    throw new Error(matches.size === 0
      ? 'Missing role: ' + name
      : 'Duplicate roles named ' + name);
  }
  return matches.first();
}

function getRoles(guild) {
  const botMember = guild.members.me;
  if (!botMember?.permissions.has('ManageRoles')) {
    throw new Error('Bot is missing Manage Roles permission.');
  }
  const verified = uniqueRole(guild, VERIFIED_ROLE_NAME);
  const unverified = uniqueRole(guild, UNVERIFIED_ROLE_NAME);
  for (const role of [verified, unverified]) {
    if (role.managed || role.position >= botMember.roles.highest.position) {
      throw new Error('Bot role must be above ' + role.name + '.');
    }
  }
  return { verified, unverified };
}

async function processMember(member, source) {
  if (!member || member.user.bot || member.guild.id !== config.guildId) return 'skipped';
  if (EXEMPT_USER_IDS.has(member.id)) {
    console.log('[auto-verify] Exempt user skipped; no role changes will be made (' + source + ').');
    return 'skipped';
  }

  let result;
  try {
    result = await verifyDiscordMember(member.id);
  } catch (error) {
    const code = error instanceof VerificationError ? error.code : 'unexpected';
    // No linked account or any API failure is an unknown state, never a reason to alter roles.
    console.warn('[auto-verify] No role changes for ' + member.id + ' (' + source + '): ' + code + ' — ' + (error instanceof Error ? error.message : 'Unknown error'));
    return 'unavailable';
  }

  let roles;
  try {
    roles = getRoles(member.guild);
    if (result.isMember) {
      if (!member.roles.cache.has(roles.verified.id)) {
        await member.roles.add(roles.verified, 'Automatic RoWifi verification: confirmed BRAF group ' + config.robloxGroupId);
      }
      if (member.roles.cache.has(roles.unverified.id)) {
        await member.roles.remove(roles.unverified, 'Automatic RoWifi verification: confirmed BRAF group ' + config.robloxGroupId);
      }
      console.log('[auto-verify] Confirmed BRAF group member: ' + member.id + ' (' + source + ').');
      return 'verified';
    }

    if (!member.roles.cache.has(roles.unverified.id)) {
      await member.roles.add(roles.unverified, 'Automatic RoWifi verification: not in BRAF group ' + config.robloxGroupId);
    }
    if (member.roles.cache.has(roles.verified.id)) {
      await member.roles.remove(roles.verified, 'Automatic RoWifi verification: not in BRAF group ' + config.robloxGroupId);
    }
    console.log('[auto-verify] Not a BRAF group member: ' + member.id + ' (' + source + ').');
    return 'unverified';
  } catch (error) {
    console.error('[auto-verify] Discord role update failed for ' + member.id + ':', error);
    return 'failed';
  }
}

export function enqueueAutomaticVerification(member, source = 'member-join') {
  if (!member || member.user.bot || member.guild.id !== config.guildId) return Promise.resolve('skipped');
  if (queued.has(member.id)) return queued.get(member.id);

  const task = queueTail.then(async () => {
    const outcome = await processMember(member, source);
    await wait(500);
    return outcome;
  });
  queued.set(member.id, task);
  queueTail = task.catch(() => {});
  task.finally(() => queued.delete(member.id)).catch(() => {});
  return task;
}

export async function startInitialVerificationScan(client) {
  if (initialScanStarted) return;
  initialScanStarted = true;
  const guild = await client.guilds.fetch(config.guildId);
  await guild.members.fetch();
  const members = [...guild.members.cache.values()].filter(member => !member.user.bot);
  console.log('[auto-verify] Starting initial scan of ' + members.length + ' existing human members.');
  const totals = { verified: 0, unverified: 0, unavailable: 0, failed: 0, skipped: 0 };
  for (const member of members) {
    const outcome = await enqueueAutomaticVerification(member, 'initial-server-scan');
    totals[outcome] = (totals[outcome] || 0) + 1;
  }
  console.log('[auto-verify] Initial scan finished: ' + JSON.stringify(totals));
}

export function startMembershipMonitoring(client) {
  if (membershipMonitorStarted) return;
  membershipMonitorStarted = true;
  console.log('[membership-monitor] Started; verified members will be rechecked every 45 seconds.');

  const runScan = async () => {
    if (membershipScanRunning) {
      console.warn('[membership-monitor] Previous scan is still running; this interval is skipped to avoid overlapping API requests.');
      return;
    }
    membershipScanRunning = true;
    try {
      const guild = await client.guilds.fetch(config.guildId);
      const roles = getRoles(guild);
      const members = [...guild.members.cache.values()].filter(member =>
        !member.user.bot && member.roles.cache.has(roles.verified.id)
      );
      const totals = { checked: 0, unavailable: 0, failed: 0, skipped: 0 };
      console.log('[membership-monitor] Checking ' + members.length + ' currently verified members.');
      for (const member of members) {
        const outcome = await enqueueAutomaticVerification(member, '45-second-membership-monitor');
        if (outcome === 'verified' || outcome === 'unverified') totals.checked += 1;
        else totals[outcome] = (totals[outcome] || 0) + 1;
      }
      console.log('[membership-monitor] Scan finished: ' + JSON.stringify(totals));
    } catch (error) {
      console.error('[membership-monitor] Scan could not complete; no bulk role changes were made:', error);
    } finally {
      membershipScanRunning = false;
    }
  };

  const timer = setInterval(() => {
    runScan().catch(error => console.error('[membership-monitor] Unexpected scan error:', error));
  }, MEMBERSHIP_CHECK_INTERVAL_MS);
  timer.unref?.();
}
