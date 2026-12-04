# Submission

- Repo: https://github.com/abduIwahid/combits-hackathon-2026
- Code freeze: 1:25 PM, 4 Dec 2026. Submit repo link + final commit hash.
- Before the test run: `relief-system/.env` holds Wadi's own GROQ_API_KEY
  (never committed). The test pack (4+ messages) auto-starts a fresh
  operation; single messages afterwards update the plan.
- Final plan + full trace to save and upload on the form:
  `relief-system/output/plan.json` and `relief-system/output/trace.txt`
  (also printed to the terminal on every run).
- Test-run slip answer (which areas make model calls): "reading" only —
  by design; planning is code.
