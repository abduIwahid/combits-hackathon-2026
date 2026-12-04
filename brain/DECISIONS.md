# Decisions

- ADR-001 (2026-12-04): Stack = Next.js 16 + React 19 + Tailwind v4 + TypeScript, App Router, src/ layout. Reason: Wadi's home stack; fastest path to a deployed demo.
- ADR-002 (2026-12-04): Design = Aurora system (Plus Jakarta Sans, accent #3385F0, clean SaaS). Reason: Wadi's standing first-choice frontend reference.
- ADR-003 (2026-12-04): Repo created and scaffold verified BEFORE the problem statement, so event time goes to the problem, not to setup.

## ADR-004: Claims are validated generally, not just transport (4 Dec, improvement round)
Extraction emits four claim kinds (transport_load, fund_transfer, work_hours,
vehicle_route). Code checks each against the accepted facts: vehicle capacity,
fund separation, stated hour limits, road rules. A rejected claim names the
specific rule, its source message, and the numbers. Partial restatements of
config facts (volunteers, operation) merge field-by-field, and a schedule
field that would break a stated hard limit (12h shift vs 8h/day max) is
refused with a printed reason while the workable value is kept.

## ADR-005: Self-check and unapplied-facts list (4 Dec)
After every solve, code re-runs the eight checks a coordinator would run
(count resolved, capacity, women-and-children section, fund separation,
weight limits, closed roads, generator vehicle for medicines, staff hours)
and prints PASS/FAIL in the plan, the saved files and the web UI. Facts the
solver does not recognise are listed as "extracted but not applied" for
coordinator review — nothing a sender said is silently dropped.

## ADR-006: One repair call for failed/empty extractions (4 Dec)
If a reading call errors (a transient HTTP 400 was observed in testing) or
returns nothing for a substantive message, exactly one repair call is made
with the failure named. Both calls appear in the trace. This rescued a fund
message in testing that a transient API error had dropped.

## ADR-007: Token-reduction experiments tested and rejected (4 Dec)
allam-2-7b used MORE tokens than gpt-oss-20b (up to 1,345/call) and broke
extraction shapes; a terser prompt saved ~13% but missed a road-closure
message in one run. Both rejected: token rank is 5 marks and counts only
when the plan passes every check; correctness is worth 25+. Final design
stays at ~9-10.5k tokens per 12-message pack, one call per message.
