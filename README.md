# HackSphere 2026 — Flood Relief Planner

An agent system that reads a pack of messy relief-coordination messages
(emails, WhatsApp texts, notices — English and Roman Urdu) and plans a
5-day flood relief operation: shelter, food, transport, medical, budget
and volunteer shifts. Messages may be stale, conflicting or irrelevant;
the system resolves them, keeps every donor fund in its own pool, refuses
impossible orders, and prints a full trace of every model call with the
model's own token counts.

**Live site: [combits-hackathon-2026.vercel.app](https://combits-hackathon-2026.vercel.app)**

![The Flood Relief Planner frontend](frontend.png)

Built for HackSphere 2026 (GDG On Campus, COMSATS University Attock) by
**Team AXIONS** — Abdul Wahid (team lead) and Abdul Moiz.

## Round 01 — result (4 Dec 2026)

**7th of 20+ teams · 88.5/100 · qualified for Round 2 (5 Dec 2026)**

Plan 22/25 · AI integration 22/25 · Wrong-message handling 14/15 ·
Efficiency & integrity **15/15** · UI/UX 8/10 · Presentation 7.5/10

The code judged in Round 01 is frozen at the git tag `round-01`
(see Releases). Round 2 work continues on `main`.

## The idea

**The model only reads. Plain code plans.**

A small language model (Groq `openai/gpt-oss-20b`, temperature 0) reads
each message once and extracts facts, rules and claims as structured
JSON. It never calculates and never decides. All arithmetic, conflict
resolution, fund-pool separation and validation are deterministic code,
so the same pack always produces the same plan — and every figure in the
plan cites the message it came from.

No fact about any pack is typed into the code. The same engine plans any
pack it is given.

## Use it on the website

- **Landing page** — the whole system at a glance: the plan, the full
  model-call trace, and every message flagged as used, stale, rejected or
  irrelevant.
- **Assessment page (`/run`)** — paste a pack of messages or upload the
  `.txt` file and the site plans it on the spot; the dashboard (fund
  donuts, cost-by-area bars, the five-day ration build-up) appears on the
  same page. Send further messages from the same page to update the plan.
  The engine runs server-side (`api/run.py`, the same pipeline as the
  command line) with the Groq key held in the Vercel environment — no key
  is asked for or stored in the browser.
- **About page (`/about`)** — the problem, the approach and the team.

## Or run the one command

```bash
python relief-system/run.py relief-system/sample_pack.txt
```

The same command is used for everything:

- **First run:** pass the message pack file. The system reads every
  message, builds the plan, prints the plan and the trace, and saves
  `relief-system/output/plan.json`, `output/trace.txt` and
  `output/messages.json` (copied to `public/data/` for the website).
- **New message afterwards:** write it to a file and run the same
  command with that file. The plan updates; an update uses at most 5
  model calls and finishes in under a minute.
- A file with 4+ messages always starts a fresh operation.

Setup for local runs: put your Groq key in `relief-system/.env`
(`GROQ_API_KEY=...`, see `relief-system/.env.example`). Python 3 standard
library only — nothing to install.

## How it works

1. **Read** — one model call per message → facts, rules, claims (plus at
   most one repair call if a read fails).
2. **Resolve** — stated rules win; dated facts supersede older ones;
   family counts follow the pack's own resolution rule.
3. **Plan** — shelter, food, transport, medical, budget and volunteer
   shifts are computed in code. Donor pools never mix; a shortfall is
   reported, never quietly covered from another pool.
4. **Validate** — every claim is checked in code: transport loads, fund
   transfers, work hours, vehicle routes. The sample pack's wrong
   message — *"send the whole month of rations in one truck"* (10,080 kg
   against a 1,000 kg truck) — is rejected with the reason printed.
5. **Report** — the plan, the full numbered trace with token totals, and
   an 8-point self-check after every solve.

## Sample pack result

112 families · 560 people · 1,680 kg of ration at Rs 260/kg ·
Rs 974,800 total (food 436,800 · bedding 280,000 · medical 196,000 ·
transport 62,000) · 8/8 self-checks pass · ≈ 9,000 tokens in about
40 seconds. A ration-rate update to Rs 280 re-plans with exactly
1 model call.

## Repository layout

- `relief-system/` — the engine: `run.py` (the one command), `extract.py`
  (reading), `plan.py` (planning + validation), `model.py` (Groq client),
  the sample pack, practice updates and adversarial tests.
- `src/app/` — the website: landing (`page.tsx`), assessment (`run/`),
  about (`about/`), themed 404.
- `api/run.py` — the same engine as a server endpoint for the website.
- `public/data/` — the latest run's `plan.json`, `trace.txt`,
  `messages.json`, which the landing page displays.
- `Flood_Relief_Planner_HackSphere2026.pptx` — the presentation
  (frontend theme, Morph transitions, charts and screenshots inside).
- `brain/` — the project brain: PRD, architecture, design system and
  decision records.

## License

MIT
