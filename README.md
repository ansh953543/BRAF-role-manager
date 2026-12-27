# BRAF Role Manager

Discord bot for controlled BRAF role administration and Roblox group verification synchronisation.

## Current milestone
- discord.js v14 slash-command bot with owner-restricted administration
- SQLite migration preview and progress tracking
- Safe `BRAF Personnel` role migration for all server members, including bots
- Explicit owner confirmation required before role changes
- Role hierarchy, duplicate role-name, and permission checks
- Roblox verification decisions remain disabled until a reliable membership lookup is connected

## Commands
- `/status` — bot health and readiness.
- `/migration-status` — latest migration state (owner only).
- `/migration-preview` — scan the server and preview members missing `BRAF Personnel` (owner only).
- `/migration-confirm migration_id:<id>` — apply the saved preview (owner only).
- `/help` — available commands.

## Safe migration behaviour
1. Run `/migration-preview` and review the counts and exact matched role ID.
2. If the preview is correct, run `/migration-confirm` with the returned migration ID.
3. The bot adds only `BRAF Personnel`; it does not remove roles in this stage.
4. The preview is bound to the exact role ID and owner who created it. If the role changes, create a new preview.
5. Members who leave, already have the role, or cannot be updated are counted and reported.

`Roblox Verified` and `Unverified` are not changed by this milestone. Failed or unavailable Roblox lookups must never be treated as proof that a member is not in the Roblox group. RoWifi integration will be considered separately only after a free and authorised API route is confirmed.

## Setup
1. Copy `.env.example` to `.env`.
2. Set `DISCORD_TOKEN`. The confirmed BRAF application, server, and owner IDs are built in as defaults; optional environment variables can override them.
3. Run `npm install`.
4. Run `npm run deploy:commands`.
5. Run `npm start`.

Never commit `.env` or share bot tokens. Use persistent storage for the SQLite database; ephemeral hosting filesystems can lose data on restart.

