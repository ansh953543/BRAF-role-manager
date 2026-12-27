# BRAF Role Manager

Discord bot for controlled BRAF role administration and automatic Roblox group verification.

## Features
- On startup, scans all existing human members in the configured BRAF Discord server.
- Automatically checks every new human member when they join.
- Uses the member's RoWifi-linked Roblox account and checks membership in Roblox group 14839702.
- Confirmed group members receive `Roblox Verified` and have `Unverified` removed.
- Members confirmed not to be in the group receive `Unverified` and have `Roblox Verified` removed.
- Missing RoWifi links, API errors, rate limits, malformed responses, and permission failures are treated as unknown; verification roles are not changed.
- Role uniqueness, bot permissions, and role hierarchy are checked before role updates.
- Owner-restricted BRAF Personnel migration with preview and confirmation.

## Required Railway variables
- `DISCORD_TOKEN`
- `ROWIFI_API_KEY`
- `ROBLOX_OPEN_CLOUD_API_KEY` (must be allowed to read group memberships for group 14839702)
- `BOT_OWNER_ID`, `CLIENT_ID`, and `GUILD_ID` (defaults are built in)
- `ROBLOX_GROUP_ID` is optional; defaults to `14839702`.

Never commit API keys or bot tokens. Keep SQLite on the persistent Railway volume.

## Commands
- `/status`
- `/migration-status` (owner only)
- `/migration-preview` (owner only)
- `/migration-confirm migration_id:<id>` (owner only)
- `/help`

There is no player-run verification command. Automatic verification starts when the bot is ready and runs for new joins.
