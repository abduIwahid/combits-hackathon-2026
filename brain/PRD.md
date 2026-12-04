# PRD — HackSphere 2026: Flood Relief Camp and Supply Distribution

Source: HackShpere_Student_Brief.pdf (received 4 Dec, ~10:54 PKT).

## Task
Read a pack of ~12 messy messages (emails/WhatsApp/notices, English +
Roman Urdu) from a flood-hit district and plan a 5-day relief operation
for displaced families across six areas: shelter, food, transport,
medical, budget, volunteer shifts. At judging the pack is UNSEEN:
different numbers, wording, senders, and constraint kinds not in the
sample. Code freeze 1:25 PM; repo link + commit hash submitted then.

## Hard requirements (from the brief)
1. Read every message from a text file, exactly as given. No facts in code.
2. Every message through the same command. No flags or hints.
3. Printed trace: every model call numbered, model name, one area tag,
   input, output, token counts as the model reports them; total at end.
4. Accept new messages after the first run; update the existing plan.
5. On conflict, keep the plan valid and print the reason in the trace.

## Limits
- Full run cut off at 2 minutes. Update: max 5 model calls, 1 minute.
- Fewer tokens score higher (ranked, only if the plan passes all checks).
- Bonus +10: every model call on the organizers' small-model list / local.

## Scoring map (100)
- Plan correctness 25: family count resolved; ration kg; trucks;
  restricted funds never cross pools; shelter capacity + women/children
  separate; transport weight limits, closed road avoided, medicines in
  a generator vehicle; all areas covered incl. doctor hours in shifts.
- AI integration + handling change 25: model reads, code computes;
  updates re-plan only affected areas within limits.
- Catching the wrong message 15: plan stays valid (8) + trace states
  the specific rule broken (7).
- Efficiency/integrity/decision quality 15: token rank; a stated
  priority rule when supplies fall short; decisions trace to a message
  + rule; no typed-in facts; clean repo/README/matching commit.
- UI/UX 10: plan per area, trace panel, rejected/stale flagged.
- Presentation 10: 3-minute demo; a drawn member explains the system.

## Design (as built)
- One reading call per message (gpt-oss-20b, Groq) -> JSON facts/rules/claims.
- Deterministic solver per area (plan.py). Resolution: stated rules win;
  dated series supersede; counts resolved by the pack's own rule.
- Claims validated against accepted facts (capacity, pools, roads,
  cold chain); rejections state the rule.
- Updates: 1 reading call; affected areas re-planned by code.
