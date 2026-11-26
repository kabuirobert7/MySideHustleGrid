# MySideHustleGrid development notes

This is an independently maintained source tree. Do not rely on hosted code-generation workflows or generated cloud services.

## Project principles

- Preserve existing public routes and directory functionality.
- Keep all ad delivery disabled by default.
- Enforce admin permissions on the server and with Supabase Row Level Security; never rely on client-side email checks.
- Keep service-role keys and ad-network secrets server-side only.
- Add database changes as versioned SQL migrations.
- Run tests and a production build before considering a change complete.
