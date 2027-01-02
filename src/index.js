import { Client, Events, GatewayIntentBits, MessageFlags } from 'discord.js';
import { config } from './config.js';
import { db, closeDatabase, markInterruptedMigrations } from './database.js';
import { handleCommand } from './commands.js';
import { enqueueAutomaticVerification, startInitialVerificationScan, startMembershipMonitoring } from './automatic-verification.js';

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers]
});
let shuttingDown = false;
const recoveredMigrations = markInterruptedMigrations();
if (recoveredMigrations > 0) {
  console.warn('[recovery] Marked ' + recoveredMigrations + ' interrupted migration(s) as failed. Run a fresh preview before retrying.');
}

client.once(Events.ClientReady, readyClient => {
  console.log('[ready] Logged in as ' + readyClient.user.tag);
  console.log('[ready] Guild restriction: ' + (config.guildId || 'not configured'));
  console.log('[ready] Database: ' + (db.open ? 'ready' : 'unavailable'));
  startInitialVerificationScan(readyClient)
    .then(() => startMembershipMonitoring(readyClient))
    .catch(error => console.error('[auto-verify] Initial scan or membership monitor could not start:', error));
});

client.on(Events.GuildMemberAdd, member => {
  enqueueAutomaticVerification(member, 'new-member-join').catch(error => console.error('[auto-verify] Join check failed:', error));
});

client.on(Events.InteractionCreate, async interaction => {
  try {
    await handleCommand(interaction, client);
  } catch (error) {
    console.error('[interaction-error]', error);
    if (!interaction.isRepliable()) return;
    const response = {
      content: 'Something went wrong while processing that command. The error has been logged.',
      flags: MessageFlags.Ephemeral
    };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(response).catch(() => {});
    } else {
      await interaction.reply(response).catch(() => {});
    }
  }
});

client.on(Events.Error, error => console.error('[discord-client-error]', error));

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('[shutdown] Received ' + signal + '; closing cleanly.');
  client.destroy();
  closeDatabase();
  process.exit(0);
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.on('unhandledRejection', reason => console.error('[unhandled-rejection]', reason));
process.on('uncaughtException', error => {
  console.error('[uncaught-exception]', error);
  void shutdown('uncaughtException');
});

client.login(config.token).catch(error => {
  console.error('[login-failed] Check DISCORD_TOKEN and bot configuration.', error);
  closeDatabase();
  process.exit(1);
});
