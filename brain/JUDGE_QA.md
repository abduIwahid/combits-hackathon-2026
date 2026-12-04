# Judge Q&A — every member should be able to answer these

**What does the model do, and what does code do?**
The model only reads: one call per message turns messy text (English or
Roman Urdu) into JSON facts, rules and claims. All arithmetic, conflict
resolution and validation are plain code, so every number can be checked
and no model call is wasted on maths.

**Why gpt-oss-20b on Groq?**
It is a small, fast model that handles Roman Urdu well and reports exact
token usage. Small model = low tokens (efficiency marks) and a full run
in ~35 seconds against a 2-minute limit. Any model could be swapped in
via RELIEF_MODEL; the design does not depend on it.

**How are conflicting family counts resolved?**
By the pack's own rule. The NGO Director's message says plan on the
higher count, so 112 beats 96 — and the decision is printed with its
source. Without a stated rule, the most recent count wins.

**How did you catch the wrong message?**
The driver's claim (a month of rations in one truck) is extracted as a
claim, not a fact. Code computes the load (112 families x 3 kg x 30 days
= 10,080 kg) and checks it against the truck's 1,000 kg capacity from
the fleet message. It breaks the capacity rule, so it is rejected, the
plan stays valid, and the trace states the rule and the 11 trips needed.

**How do restricted funds stay separate?**
Each fund is a pool tagged with its allowed areas. A cost is charged
only to a pool whose areas include it: rations to food, medicine packs
to medical, bedding and transport to shelter/transport. Pools are never
topped up from each other; a shortfall is reported with the priority
rule (food first, then medical) instead of being silently covered.

**How do updates stay within 5 calls / 1 minute?**
An update is one reading call for the new message. Code then re-plans
only the areas that message's facts touch (a rate change re-plans food
and budget). Our updates use 1 call and a few seconds.

**What happens if the model returns bad JSON or the API fails?**
The call is recorded in the trace as an error, the message is skipped,
and the plan is still produced from the remaining messages. Nothing
crashes.

**Where are the facts in your code?**
Nowhere. The sample pack is a data file; the code contains only the
extraction schema and generic planning rules (capacity, pools,
supersession). The unseen pack runs through the same command unchanged.

**What breaks if you remove a part?**
Without extraction validation, claims become facts and the wrong
message corrupts the plan. Without the trace, token honesty cannot be
checked. Without per-area solvers, an update would need a full re-read.
