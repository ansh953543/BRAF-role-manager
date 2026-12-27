# BRAF Role Manager

Discord bot for controlled BRAF role administration and Roblox group verification synchronisation.

## Initial milestone
- discord.js v14 slash-command bot
- Owner-restricted administrative commands
- SQLite migration tracking
- Environment-based configuration

RoWifi integration and bulk role-changing commands are intentionally not enabled yet. We will add them after confirming a free and authorised integration path.

## Setup
1. Copy `.env.example` to `.env`.
2. Set `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`, and `BOT_OWNER_ID`.
3. Run `npm install`.
4. Run `npm run deploy:commands`.
5. Run `npm start`.

Never commit `.env` or share bot tokens. Use persistent storage for the SQLite database; ephemeral hosting filesystems can lose data on restart.

## Commands
- `/status` — bot health and readiness.
- `/migration-status` — owner-only latest migration state.
- `/help` — available commands.

Bulk role changes are disabled in this foundation build. Future migrations require a preview, explicit owner confirmation, durable progress tracking, rate-limit handling, and a report for unavailable Roblox/RoWifi data. A failed lookup must never be treated as proof that a member is not in the Roblox group.
