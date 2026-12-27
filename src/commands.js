import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { config } from './config.js';
import { db, getLatestMigration } from './database.js';

export const commandDefinitions = [
  new SlashCommandBuilder().setName('status').setDescription('Show BRAF Role Manager health and readiness.'),
  new SlashCommandBuilder().setName('migration-status').setDescription('Show the latest BRAF role migration status (bot owner only).'),
  new SlashCommandBuilder().setName('help').setDescription('Show available BRAF Role Manager commands.')
].map(command => command.toJSON());

function isOwner(interaction) {
  return Boolean(config.ownerId && interaction.user.id === config.ownerId);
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
        '• RoWifi integration: Not connected yet',
        '• Bulk role changes: Disabled in this foundation build'
      ].join('\n'),
      flags: MessageFlags.Ephemeral
    });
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
      '• Updated: ' + latest.updated_at
    ].join('\n') : 'No role migrations have been recorded yet.';
    await interaction.reply({ content, flags: MessageFlags.Ephemeral });
    return;
  }

  if (interaction.commandName === 'help') {
    await interaction.reply({
      content: [
        '**BRAF Role Manager commands**',
        '• `/status` — bot health and readiness',
        '• `/migration-status` — latest migration record (owner only)',
        '• `/help` — this command list',
        '',
        'Bulk role-changing commands are not enabled yet.'
      ].join('\n'),
      flags: MessageFlags.Ephemeral
    });
  }
}
