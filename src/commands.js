import { randomUUID } from 'node:crypto';
import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { config } from './config.js';
import { db, getLatestMigration, createMigration, getMigration, claimMigration, updateMigration } from './database.js';
import { verifyDiscordMember, VerificationError } from './verification.js';

const PERSONNEL_ROLE_NAME = 'BRAF Personnel';

export const commandDefinitions = [
  new SlashCommandBuilder().setName('status').setDescription('Show BRAF Role Manager health and readiness.'),
  new SlashCommandBuilder().setName('verify-roblox').setDescription('Check your RoWifi-linked Roblox account against BRAF group membership.'),
  new SlashCommandBuilder().setName('migration-status').setDescription('Show the latest BRAF role migration status (bot owner only).'),
  new SlashCommandBuilder().setName('migration-preview').setDescription('Preview adding BRAF Personnel to members (bot owner only).'),
  new SlashCommandBuilder().setName('migration-confirm').setDescription('Confirm a previously previewed personnel-role migration (bot owner only).')
    .addStringOption(option => option.setName('migration_id').setDescription('The ID returned by migration-preview.').setRequired(true)),
  new SlashCommandBuilder().setName('help').setDescription('Show available BRAF Role Manager commands.')
].map(command => command.toJSON());

function isOwner(interaction) {
  return Boolean(config.ownerId && interaction.user.id === config.ownerId);
}

function findUniqueRole(guild, roleName) {
  const matches = guild.roles.cache.filter(role => role.name === roleName);
  if (matches.size !== 1) {
    throw new Error(matches.size === 0
      ? 'Could not find the exact role named ' + roleName + '.'
      : 'More than one role is named ' + roleName + '. Rename duplicates so the role name is unique.');
  }
  return matches.first();
}

function requireAdminContext(interaction) {
  if (!isOwner(interaction)) throw new Error('Only the configured BRAF bot owner can use this command.');
  if (!interaction.guild || !interaction.guild.members.me) throw new Error('This command must be used inside the configured BRAF server.');
}

export async function handleCommand(interaction, client) {
  if (!interaction.isChatInputCommand()) return;
  if (config.guildId && interaction.guildId !== config.guildId) {
    await interaction.reply({ content: 'This bot is configured for its designated BRAF server only.', flags: MessageFlags.Ephemeral });
    return;
  }

  if (interaction.commandName === 'status') {
    const latest = interaction.guildId ? getLatestMigration(interaction.guildId) : null;
    const latency = client.ws.ping >= 0 ? String(client.ws.ping) + ' ms' : 'Connecting';
    await interaction.reply({
      content: [
        '**BRAF Role Manager — Status**',
        '• Bot: Online',
        '• WebSocket: ' + latency,
        '• Database: ' + (db.open ? 'Connected' : 'Unavailable'),
        '• Latest migration: ' + (latest ? latest.status : 'None recorded'),
        '• Personnel role migration: Preview and owner confirmation enabled',
        '• Roblox verification: ' + (config.rowifiApiKey && config.robloxOpenCloudApiKey ? 'API keys configured; use /verify-roblox' : 'Not configured')
      ].join('\n'),
      flags: MessageFlags.Ephemeral
    });
    return;
  }


  if (interaction.commandName === 'verify-roblox') {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const guild = interaction.guild;
      if (!guild) throw new Error('Use this command inside the BRAF server.');
      const member = await guild.members.fetch(interaction.user.id);
      const botMember = guild.members.me;
      if (!botMember?.permissions.has('ManageRoles')) throw new Error('The bot is missing Manage Roles permission. No roles were changed.');
      const verifiedRole = findUniqueRole(guild, 'Roblox Verified');
      const unverifiedRole = findUniqueRole(guild, 'Unverified');
      for (const role of [verifiedRole, unverifiedRole]) {
        if (role.managed || role.position >= botMember.roles.highest.position) {
          throw new Error('The bot role must be above both Roblox Verified and Unverified roles. No roles were changed.');
        }
      }
      const result = await verifyDiscordMember(interaction.user.id);
      if (result.isMember) {
        if (!member.roles.cache.has(verifiedRole.id)) await member.roles.add(verifiedRole, 'RoWifi-linked account confirmed in BRAF group ' + config.robloxGroupId);
        if (member.roles.cache.has(unverifiedRole.id)) await member.roles.remove(unverifiedRole, 'RoWifi-linked account confirmed in BRAF group ' + config.robloxGroupId);
        await interaction.editReply('**Roblox verification successful.** Your RoWifi-linked account is in the BRAF group. Roblox Verified has been applied.');
      } else {
        if (!member.roles.cache.has(unverifiedRole.id)) await member.roles.add(unverifiedRole, 'RoWifi-linked account not found in BRAF group ' + config.robloxGroupId);
        if (member.roles.cache.has(verifiedRole.id)) await member.roles.remove(verifiedRole, 'RoWifi-linked account not found in BRAF group ' + config.robloxGroupId);
        await interaction.editReply('Your RoWifi-linked account was not found in the BRAF group. Unverified has been applied.');
      }
    } catch (error) {
      const message = error instanceof VerificationError || error instanceof Error ? error.message : 'Unexpected verification error.';
      await interaction.editReply('**Verification could not be completed.** ' + message);
    }
    return;
  }

  if (interaction.commandName === 'migration-status') {
    if (!isOwner(interaction)) {
      await interaction.reply({ content: 'Only the configured BRAF bot owner can use this command.', flags: MessageFlags.Ephemeral });
      return;
    }
    const latest = interaction.guildId ? getLatestMigration(interaction.guildId) : null;
    const content = latest ? [
      '**Latest migration**',
      '• ID: ' + latest.id,
      '• Status: ' + latest.status,
      '• Started by: <@' + latest.started_by + '>',
      '• Created: ' + latest.created_at,
      '• Updated: ' + latest.updated_at,
      '• Planned additions: ' + (latest.summary.planned_additions ?? 'Not available'),
      '• Processed: ' + (latest.summary.processed_member_ids?.length ?? 0),
      '• Added: ' + (latest.summary.added ?? 0),
      '• Skipped: ' + (latest.summary.skipped ?? 0),
      '• Failed: ' + (latest.summary.failed ?? 0),
      latest.summary.recovery_note || ''
    ].filter(Boolean).join('\n') : 'No role migrations have been recorded yet.';
    await interaction.reply({ content, flags: MessageFlags.Ephemeral });
    return;
  }

  if (interaction.commandName === 'migration-preview') {
    try {
      requireAdminContext(interaction);
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const guild = interaction.guild;
      const me = guild.members.me;
      if (!me.permissions.has('ManageRoles')) throw new Error('The bot is missing the Manage Roles permission.');
      const role = findUniqueRole(guild, PERSONNEL_ROLE_NAME);
      if (role.managed || role.position >= me.roles.highest.position) {
        throw new Error('The BRAF Personnel role is managed or is not below the bot role. Move the bot role above it.');
      }
      const members = await guild.members.fetch();
      const missing = members.filter(member => !member.roles.cache.has(role.id));
      const migrationId = randomUUID();
      const summary = {
        operation: 'add_personnel_role_only',
        role_id: role.id,
        role_name: role.name,
        scanned: members.size,
        already_had_role: members.size - missing.size,
        planned_member_ids: [...missing.keys()],
        planned_additions: missing.size,
        note: 'This stage only adds BRAF Personnel. It does not remove Roblox Verified or assign Unverified because Roblox group membership is not yet connected.'
      };
      createMigration({ id: migrationId, guildId: guild.id, startedBy: interaction.user.id, summary });
      await interaction.editReply({
        content: [
          '**BRAF Personnel — Migration Preview**',
          '• Members scanned (including bots): ' + members.size,
          '• Already have role: ' + summary.already_had_role,
          '• Planned additions: ' + missing.size,
          '• Role matched: ' + role.name + ' (`' + role.id + '`)',
          '',
          '**No roles have been changed.**',
          'To apply this exact preview, run `/migration-confirm` with migration ID:',
          '`' + migrationId + '`',
          '',
          'Roblox Verified and Unverified roles are deliberately untouched until a reliable Roblox membership check is connected.'
        ].join('\n')
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error.';
      if (interaction.deferred || interaction.replied) await interaction.editReply({ content: 'Migration preview failed: ' + message });
      else await interaction.reply({ content: 'Migration preview failed: ' + message, flags: MessageFlags.Ephemeral });
    }
    return;
  }

  if (interaction.commandName === 'migration-confirm') {
    try {
      requireAdminContext(interaction);
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const guild = interaction.guild;
      const migrationId = interaction.options.getString('migration_id', true).trim();
      const migration = getMigration(migrationId, guild.id);
      if (!migration) throw new Error('Migration ID not found for this server. Run migration-preview again.');
      if (migration.status !== 'preview') throw new Error('This preview is no longer available. Current status: ' + migration.status);
      if (migration.started_by !== interaction.user.id) throw new Error('Only the owner who created this preview can confirm it.');
      if (migration.summary.operation !== 'add_personnel_role_only') throw new Error('Unsupported migration operation.');
      const me = guild.members.me;
      if (!me.permissions.has('ManageRoles')) throw new Error('The bot is missing the Manage Roles permission.');
      const role = findUniqueRole(guild, PERSONNEL_ROLE_NAME);
      if (role.id !== migration.summary.role_id || role.managed || role.position >= me.roles.highest.position) {
        throw new Error('The role configuration or hierarchy changed since preview. Run migration-preview again.');
      }
      const currentMembers = await guild.members.fetch();
      if (!claimMigration({ id: migrationId, guildId: guild.id, startedBy: interaction.user.id })) {
        throw new Error('This preview was already confirmed or is no longer available. Create a fresh preview.');
      }
      let added = 0;
      let skipped = 0;
      let failed = 0;
      const failures = [];
      const processedMemberIds = [];
      const saveProgress = status => updateMigration({
        id: migrationId,
        guildId: guild.id,
        status,
        summary: { ...migration.summary, added, skipped, failed, failures, processed_member_ids: processedMemberIds }
      });
      for (const memberId of migration.summary.planned_member_ids) {
        try {
          const member = currentMembers.get(memberId);
          if (!member || member.roles.cache.has(role.id)) {
            skipped += 1;
          } else {
            await member.roles.add(role, 'BRAF Personnel migration confirmed by server owner');
            added += 1;
          }
        } catch (error) {
          failed += 1;
          if (failures.length < 10) failures.push(memberId + ': ' + (error instanceof Error ? error.message : 'Unknown error'));
        }
        processedMemberIds.push(memberId);
        saveProgress('running');
      }
      const finalSummary = { ...migration.summary, added, skipped, failed, failures, processed_member_ids: processedMemberIds };
      updateMigration({ id: migrationId, guildId: guild.id, status: failed ? 'failed' : 'completed', summary: finalSummary });
      await interaction.editReply({
        content: [
          '**BRAF Personnel migration finished**',
          '• Successfully added: ' + added,
          '• Skipped (left server or already had role): ' + skipped,
          '• Failed: ' + failed,
          '• Migration ID: `' + migrationId + '`',
          failed ? 'Some members could not be updated. Check bot permissions and `/migration-status` before retrying.' : 'All planned additions were processed.',
          failures.length ? 'First errors: ' + failures.join(' | ') : ''
        ].filter(Boolean).join('\n')
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error.';
      if (interaction.deferred || interaction.replied) await interaction.editReply({ content: 'Migration confirmation failed: ' + message });
      else await interaction.reply({ content: 'Migration confirmation failed: ' + message, flags: MessageFlags.Ephemeral });
    }
    return;
  }

  if (interaction.commandName === 'help') {
    await interaction.reply({
      content: [
        '**BRAF Role Manager commands**',
        '• `/status` — bot health and readiness',
        '• `/migration-status` — latest migration state (owner only)',
        '• `/migration-preview` — preview BRAF Personnel additions (owner only)',
        '• `/migration-confirm` — apply a saved preview (owner only)',
        '• `/help` — this command list',
        '',
        'Verification API errors never cause role changes.'
      ].join('\n'),
      flags: MessageFlags.Ephemeral
    });
  }
}

