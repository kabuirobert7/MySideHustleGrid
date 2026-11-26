# Independent rebuild status

## Completed in this working copy
- Preserved the original public directory pages and components.
- Removed the original `.env` secrets from this copy; `.env.example` contains placeholders only.
- Replaced the Lovable Vite wrapper with standard Vite, TanStack Start, React, and Tailwind plugins.
- Removed the Lovable preview authentication-storage bridge and use normal Supabase browser session storage.
- Added a Supabase SQL migration for monetization roles, global settings, websites, networks, placements, daily reporting, RLS, and the initial verified-email super-admin bootstrap.
- Removed the old project ID from `supabase/config.toml` so this copy cannot accidentally be linked to the previous project.

## Not yet verified or completed
- Dependency installation timed out in this environment; the production build and tests have not run successfully.
- The migration has not been applied to a Supabase project.
- A new owner-controlled Supabase project and its credentials still need to be configured.
- Added the first `/admin` screen: password sign-in, database-role verification, sign-out, and global ads/test-mode controls. This screen requires the Supabase migration and environment configuration before it can be used.
- Network configuration UI, website manager, placement manager, reporting UI, and safe public ad delivery still need to be implemented.
- Cloudflare Worker deployment and runtime secrets still need to be verified.

## Safe defaults
- Global ads disabled; test mode enabled.
- Websites, networks, and placements disabled by default.
- No production database or hosting changes are made by this source preparation.
