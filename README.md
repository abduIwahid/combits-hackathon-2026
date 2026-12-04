# HackSphere 2026 — Flood Relief Planner

An agent system that reads a pack of messy relief-coordination messages
(emails, WhatsApp texts, notices — English and Roman Urdu) and plans a
5-day flood relief operation: shelter, food, transport, medical, budget
and volunteer shifts. Messages may be stale, conflicting or irrelevant;
the system resolves them, keeps every donor fund in its own pool, and
prints a full trace of every model call with the model's own token counts.

Built for HackSphere 2026 (GDG On Campus, COMSATS University Attock).

## The one command

```bash
python relief-system/run.py relief-system/sample_pack.txt
```

The same command is used for everything:

- **First run:** pass the message pack file. The system reads every
  message, builds the plan, prints the plan and the trace, and saves
  `relief-system/output/plan.json`, `output/trace.txt` and
  `output/messages.json`.
- **New message afterwards:** write it to a file and run the same
  command with that file. The plan is updated; only the affected areas
  are re-planned, and the update's own token total is printed.
- A file with many messages always starts a fresh operation.

No flags, no hints, no edits between runs — and no facts typed into the
code. Every number in the plan comes from the message file.

## Setup

1. Python 3.10+ (standard library only — nothing to install).
2. A Groq API key: copy `relief-system/.env.example` to
   `relief-system/.env` and set `GROQ_API_KEY`. Test the key first:
   a full run of the sample pack takes ~35 seconds (limit: 2 minutes)
   and each update a few seconds (limit: 1 minute, max 5 model calls —
   this system uses exactly 1).

## How it works

- **The model only reads.** One small, fast model
  (`openai/gpt-oss-20b` on Groq) turns each message into structured
  facts, rules and claims as JSON. Language — including Roman Urdu —
  is the model's job.
- **Plain code does everything else.** Arithmetic, conflict resolution
  (a stated rule wins; dated facts supersede older ones), fund-pool
  separation, vehicle capacity and road-rule checks, cold-chain routing
  and shift feasibility are deterministic code in
  `relief-system/plan.py`. That is why the plan is auditable: every
  decision cites its source message and the rule applied.
- **Wrong messages are caught by validation, not by guessing.** Claims
  are checked against every stated rule — vehicle capacity, fund
  separation, hour limits, road rules. A breaking claim is rejected, the
  plan stays valid, and the trace states the specific rule it broke.
- **The plan checks itself.** After every run, eight checks (capacity,
  fund separation, weight limits, closed roads, cold chain, staff hours,
  count resolution, separate sections) print PASS/FAIL with the plan.
  Facts the solver cannot apply are listed for coordinator review,
  never silently dropped. A failed or empty model call gets exactly one
  repair call, recorded in the trace.
- **Token discipline.** One reading call per message, a compact
  extraction schema, a small model, and zero model calls in planning.
  The sample pack's full run uses ~9,000-10,500 tokens end to end.

## Web interface

```bash
npm install
npm run dev   # http://localhost:3000
```

Three views — **Plan** (one card per area with the key numbers),
**Trace** (every numbered model call with tokens), and **Messages**
(every message flagged used / stale / rejected / irrelevant, with the
reason). The CLI refreshes the data under `public/data/` on every run.

## Files

- `relief-system/run.py` — the one command (entry point)
- `relief-system/extract.py` — message reading (the only model calls)
- `relief-system/plan.py` — planning, resolution and validation (no AI)
- `relief-system/model.py` — Groq client; token counts from the API
- `relief-system/sample_pack.txt` — the sample pack from the brief (data)
- `relief-system/practice_update_rate.txt`, `practice_wrong.txt` — the
  brief's two practice messages, for testing updates
- `brain/` — problem, architecture, decisions and judge Q&A notes

## Practice runs

```bash
python relief-system/run.py relief-system/sample_pack.txt
python relief-system/run.py relief-system/practice_update_rate.txt   # rate change: food + budget re-planned, 1 call
python relief-system/run.py relief-system/practice_wrong.txt          # one-truck claim: rejected, capacity rule stated
```
