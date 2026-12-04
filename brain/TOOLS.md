# Tools

- GitHub — repo abduIwahid/combits-hackathon-2026, main branch only.
- Vercel — deployment; import the repo, framework preset Next.js, no env vars needed for the shell.
- Supabase (only if Phase 1 decides data needs it) — free tier; keys go in .env.local locally and in Vercel env settings, never in the repo.
- Fallback if a service is down: local seed data in src/lib/ keeps the demo alive. The demo must never depend on a third-party API being up.
