# Architecture

## Stack
- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS v4 (CSS-first config in src/app/globals.css)
- Font: Plus Jakarta Sans (next/font/google)
- Deploy: Vercel
- Data (only if the problem needs it): Supabase, or local seed data first — decide in Phase 1, log in DECISIONS.md

## Folders
- src/app/ — routes (page.tsx per route), layout.tsx, globals.css
- src/components/ — shared UI pieces (create when the second user of a piece appears)
- src/lib/ — data access, helpers, seed data
- public/ — static assets
- brain/ — this project brain

## Conventions
- Server components by default; "use client" only where interaction needs it.
- This is Next 16: APIs differ from older versions. Check node_modules/next/dist/docs/ before using an unfamiliar API (see AGENTS.md).
- Keep pages thin: fetch in the page, render with components, logic in src/lib/.
- Tailwind theme tokens live in globals.css @theme (accent, ink, muted, line, soft). Use tokens, not raw hex, in components.
