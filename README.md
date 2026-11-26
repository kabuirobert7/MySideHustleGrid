# MySideHustleGrid

Independent working copy of the MySideHustleGrid website. This repository is being separated from Lovable and will use a Supabase project controlled by the site owner.

## Stack

- React 19 + TypeScript
- TanStack Start / TanStack Router
- Vite + Tailwind CSS
- Supabase Auth and database
- Cloudflare Workers hosting (deployment configuration still needs verification)

## Local development

1. Install Node.js LTS and Bun (or use npm).
2. Copy `.env.example` to `.env` and fill it with credentials from a Supabase project you control.
3. Install dependencies with `bun install` or `npm install`.
4. Start the development server with `bun run dev` or `npm run dev`.
5. Run checks with `bun run test`, `bun run lint`, and `bun run build`.

## Supabase setup status

The SQL migration in `supabase/migrations/` creates the monetization foundation: role assignments, a designated initial super-admin bootstrap, global ad settings, websites, ad networks, placements, daily reporting, and row-level security policies. It has **not** been applied to any live database.

Before connecting or deploying, create a new Supabase project owned by the site owner, verify its project URL and publishable key, configure server-only secrets in the hosting environment, and apply the migration to that new project. The designated initial super-admin account is granted only after its email is confirmed.

## Security defaults

- Global ads are disabled and test mode is enabled by default.
- Websites, ad networks, and placements start disabled.
- Never commit `.env` or `.dev.vars`.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` in browser code or any `VITE_*` variable.
- Monetization tables are protected by row-level security.
- Public ad delivery is not implemented yet; do not add live publisher scripts until the server-side validation and consent/safety controls are implemented and tested.

## Remaining work

- Verify clean dependency installation, tests, type-checking, and production build.
- Complete independent Supabase project setup and verify authentication.
- Build and test the protected admin interface and safe ad-slot delivery.
- Verify Cloudflare Worker build and runtime environment configuration.
- Deploy only with the site owner's explicit approval.
