# Round 2 — Prep (event: Fri 5 Dec 2026)

Round 1 closed: 7th of 20+ teams, 88.5/100, qualified (Top 12).
Round 1 code is frozen at git tag `round-01` (GitHub Release published).
Wadi sends the Round 2 problem + details on the day; build starts the
moment they land. Nothing about the Round 2 format is assumed here.

## Score-gap analysis (Round 1 → where Round 2 marks hide)
- Plan correctness 22/25 (-3): extraction edge cases are the risk. Keep
  the repair call; consider a second-pass consistency read ONLY if the
  Round 2 rules reward it and the token/time budget allows.
- AI integration 22/25 (-3): the update flow is now a strength (Run It
  Live + Talk to the Agent). Demo it early if Round 2 keeps the format.
- Wrong message 14/15 (-1): claim validation covers transport load,
  fund transfer, work hours, vehicle route. Any new claim family in the
  Round 2 pack gets a validator before anything else.
- Efficiency/integrity 15/15: do not touch the architecture. Model only
  reads; code plans; trace is honest.
- UI/UX 8/10 (-2): theme is set (Harry Potter, Gryffindor). Round 2
  effort goes to clarity of the new problem's data, not new decoration.
- Presentation 7.5/10 (-2.5): biggest recoverable gap. Prepare the
  3-minute script structure in advance: problem (30s) → design rule
  (30s) → live run (60s) → wrong message refused (30s) → numbers (30s).

## Morning checklist (Round 2 day)
1. `git checkout .` then `git pull` on the laptop; `git log -1` noted.
2. relief-system/.env key in place (never in chat).
3. One practice run on the sample pack; expect ~9,000 tokens, 8/8 checks.
4. Slip answer stays "reading" (only area that makes model calls),
   unless the Round 2 brief changes the areas.
5. Outputs to upload live in relief-system/output/ (plan.json, trace.txt).
6. GROQ_API_KEY on Vercel still pending Wadi's paste — the website's
   live run and agent chat need it; the CLI run does not.

## Standing rules that carry over
- One command, no flags, no facts typed into code.
- Every model call traced with the model's own token counts.
- Updates: same command, 1–3 messages, state carries over.
- Freeze discipline: after the Round 2 freeze time, no pushes; the
  submitted hash must equal laptop `git log -1`.
