import { REST, Routes } from 'discord.js';
import { config } from './config.js';
import { commandDefinitions } from './commands.js';

const rest = new REST({ version: '10' }).setToken(config.token);

try {
  if (config.guildId) {
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body: commandDefinitions });
    console.log('Registered ' + commandDefinitions.length + ' guild commands for ' + config.guildId + '.');
  } else {
    await rest.put(Routes.applicationCommands(config.clientId), { body: commandDefinitions });
    console.log('Registered ' + commandDefinitions.length + ' global commands.');
  }
} catch (error) {
  console.error('[command-registration-failed]', error);
  process.exitCode = 1;
}
