# BRAF Role Manager

Discord bot for controlled BRAF role administration and Roblox group verification.

## Features
- Owner-restricted BRAF Personnel migration with preview and confirmation.
- `/verify-roblox` checks the invoking Discord member's RoWifi-linked Roblox account against BRAF Roblox group 14839702.
- Confirmed group members receive `Roblox Verified` and have `Unverified` removed.
- A successful membership response with no matching membership receives `Unverified` and has `Roblox Verified` removed.
- API errors, permission failures, missing links, malformed responses, and rate limits make no verification role changes.
- Role uniqueness, bot permissions, and role hierarchy are checked before role updates.

## Required Railway variables
- `DISCORD_TOKEN`
- `ROWIFI_API_KEY`
- `ROBLOX_OPEN_CLOUD_API_KEY` (must be allowed to read group memberships for group 14839702)
- `BOT_OWNER_ID`, `CLIENT_ID`, and `GUILD_ID` (defaults are built in)
- `ROBLOX_GROUP_ID` is optional; defaults to `14839702`.

Never commit API keys or bot tokens. Keep SQLite on the persistent Railway volume.

## RoWifi API
Uses RoWifi API v3: `GET /guilds/{guild.id}/members/{user.id}` with `Authorization: Bot TOKEN`, which returns the guild-scoped linked Roblox ID.

## Commands
- `/status`
- `/verify-roblox`
- `/migration-status` (owner only)
- `/migration-preview` (owner only)
- `/migration-confirm migration_id:<id>` (owner only)
- `/help`
