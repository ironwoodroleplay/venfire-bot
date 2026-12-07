# VenFire Utilities

Install the locked dependencies with `npm ci` and start the bot with `npm start`. The application lives at `src/index.js`. The root `index.js` also starts it so a Bot-Hosting deployment using the default entry file can load the same application. The locked discord.js dependency requires Node.js 18 or newer. Bot-Hosting offers Node.js 24.

Set the variables in `.env.example` locally or configure them through the host environment. Use the VenFire PostgreSQL database with the shared dashboard schema already applied. The bot does not provision that schema. The bot uses `DISCORD_TOKEN` and the separate dashboard uses `DISCORD_BOT_TOKEN`.

## Move the shared database from Neon to Supabase

Both applications already use PostgreSQL through `pg` and read their connection from `DATABASE_URL`. Migrate the existing VenFire schema and data so that both deployments can point to the same Supabase project. The repository's setup scripts cover only parts of the schema.

1. Create a dedicated VenFire Supabase project and disable its Data API before importing tables. The applications connect from their servers and have no dependency on that API. In the project's **Connect** panel, copy the host, port, database, and user for the session pooler. Use the direct endpoint for migration if your machine can reach it.
2. Rehearse on a fresh project with a backup of the Neon database. Use Neon's direct endpoint as the source and PostgreSQL client tools at least as new as the Neon server. Check which schemas and extensions VenFire uses first. The commands below assume all application objects are in `public`. Add any other application schemas and enable required supported extensions in Supabase before restoring.

   Run outside the Git checkout. Replace the example host, database, and user with the values from each provider. The tools prompt for passwords. Set up certificate verification for each connection using the provider's TLS instructions before running these commands.

   ```powershell
   pg_dump -h NEON_HOST -p 5432 -U NEON_USER -d NEON_DATABASE -W --format=custom --no-owner --no-privileges --schema=public --file=venfire.dump
   pg_restore --list --file=venfire-restore.list venfire.dump
   ```

   In `venfire-restore.list`, comment out the entry for creating the `public` schema if present. Supabase already provides that schema. Keep the table, sequence, data, and constraint entries. Use a destination whose application tables are empty.

   ```powershell
   pg_restore -h SUPABASE_SESSION_HOST -p 5432 -U SUPABASE_SESSION_USER -d postgres -W --no-owner --no-privileges --exit-on-error --single-transaction --use-list=venfire-restore.list venfire.dump
   ```

3. Compare source and destination table counts and verify settings, pending LOAs, shifts, training records, and tickets. Check that inserts receive valid new IDs from the restored sequences. Account for any custom PostgreSQL roles or grants separately since the restore omits source ownership and ACLs.
4. Schedule the actual switch with the hosting owner. Pause the bot and dashboard writes, including the bot's scheduled jobs, before taking the final Neon dump. Repeat the verified restore procedure on the fresh production target while writes are paused.
5. Set Bot-Hosting's `DATABASE_URL` to the Supabase **Session pooler** URI on port 5432. Set Vercel's production `DATABASE_URL` to the Supabase **Transaction pooler** URI on port 6543. Use the complete URI from the **Connect** panel for each mode, with a URL-encoded database password. The dashboard uses parameterized queries without named prepared statements.
6. Redeploy the dashboard and restart the bot. Confirm both point to the same Supabase database. Check dashboard sign-in, an existing record in both apps, and a controlled write that both apps can read. Keep the previous Neon database available until the switch is verified. If Supabase has already accepted writes when a rollback is needed, reconcile those writes before sending either app back to Neon.

See the [Supabase Neon migration guide](https://supabase.com/kb/guides/migrate-from-neon) and [PostgreSQL connection options](https://supabase.com/docs/guides/database/connecting-to-postgres).

Enable the Server Members and Message Content privileged intents for the VenFire Discord application. The bot uses Server Members for the REST member list and member events. Its highest role must be above the configurable LOA role to assign or remove it.

Run `npm run deploy` when the guild slash command definitions change. This replaces the registered guild command set with the definitions in the checkout.
