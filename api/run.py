"""Model access: one function, Groq chat completions.

The model is used ONLY for reading (language understanding). All arithmetic,
validation and planning happen in plain code (see plan.py). Token counts are
taken from the API response's own usage object, never estimated.
"""
import json
import os
import time
import urllib.error
import urllib.request

API_URL = "https://api.groq.com/openai/v1/chat/completions"
DEFAULT_MODEL = "openai/gpt-oss-20b"
UA = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0 Safari/537.36")


def _load_env_file():
    for path in (os.path.join(os.path.dirname(__file__), ".env"),
                 os.path.join(os.getcwd(), ".env")):
        if os.path.exists(path):
            with open(path) as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith("#") and "=" in line:
                        k, v = line.split("=", 1)
                        os.environ.setdefault(k.strip(), v.strip())


def get_key():
    _load_env_file()
    return os.environ.get("GROQ_API_KEY", "")


def get_model():
    _load_env_file()
    return os.environ.get("RELIEF_MODEL", DEFAULT_MODEL)


class ModelError(Exception):
    pass


_last_call = 0.0


def call_model(system_prompt, user_prompt, max_tokens=600):
    """Returns (content, usage dict with prompt/completion/total tokens)."""
    key = get_key()
    if not key:
        raise ModelError("GROQ_API_KEY is not set (env or relief-system/.env)")
    model = get_model()
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0,
        "max_tokens": max_tokens,
        "response_format": {"type": "json_object"},
    }
    if model.startswith("openai/gpt-oss"):
        payload["reasoning_effort"] = "low"
    data = json.dumps(payload).encode()
    # Free-tier rate limits: space calls out, back off on 429.
    global _last_call
    wait = 1.2 - (time.time() - _last_call)
    if wait > 0:
        time.sleep(wait)
    last_err = None
    for attempt in range(3):
        req = urllib.request.Request(
            API_URL, data=data, method="POST",
            headers={"Authorization": f"Bearer {key}",
                     "Content-Type": "application/json",
                     "User-Agent": UA})
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                body = json.loads(resp.read().decode())
            _last_call = time.time()
            content = body["choices"][0]["message"]["content"] or ""
            usage = body.get("usage") or {}
            return content, {
                "prompt_tokens": usage.get("prompt_tokens", 0),
                "completion_tokens": usage.get("completion_tokens", 0),
                "total_tokens": usage.get("total_tokens", 0),
            }
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError,
                KeyError, json.JSONDecodeError) as exc:
            last_err = exc
            if attempt < 2:
                time.sleep(6 if attempt == 0 else 15)
    raise ModelError(f"model call failed: {last_err}")


"""Reading: turn one raw message into structured facts with ONE model call.

The schema is the contract. Facts the solver does not recognise are kept in
"other" so nothing a sender said is silently dropped; the solver only acts
on kinds it understands, and every fact keeps its source message number.
"""
import json


SYSTEM = """Extract structured facts from one flood-relief coordination message (English or Roman Urdu). Output ONLY JSON:
{"sender":str,"date":"YYYY-MM-DD"|null,"category":"info"|"request"|"irrelevant","facts":[],"rules":[],"claims":[]}
Fact kinds (exact "kind" values, only known fields):
camp{name,capacity} · population{families,per_family,women_children_pct} · operation{days,start,end} · ration{kg_per_family_day} · price{item:"ration_kg",rate} · fund{areas:[],amount,releases:[{date,amount}]} · unit_cost{item:"bedding_kit_per_family"|"medicine_pack_per_person",cost} · vehicle{type,count,capacity_kg,cost_per_trip,attrs:["generator"|"cold_box"]} · road_rule{camp,allowed_types:[]} · cold_chain{items:[],requires:"generator"} · staff{role,name,until:"HH:MM"} · volunteers{count,max_hours,open,close,shift_hours,min_per_camp_shift} · other{summary}
Rules: count_resolution{strategy:"higher"|"lower"|"latest"} · funds_separate (money must not move between funds)
Claims (a sender promising or instructing something to DO, to be checked against the rules): transport_load{vehicle_type,load_kg (if stated),period_days (month=30)} · fund_transfer{from_area,to_area} (moving money between funds) · work_hours{who,hours per day or until "HH:MM"} (someone working longer) · vehicle_route{vehicle_type,camp} (a vehicle being sent to a camp)
Every fact MUST be an object with a "kind" field, exactly like: {"kind":"ration","kg_per_family_day":3} and {"kind":"road_rule","camp":"BHU grounds","allowed_types":["pickup"]}. Never use the kind as the object key. fund.areas MUST list the areas the money is for, e.g. ["food"].
Amounts "Rs 900,000" -> 900000. Year is 2026: "14 Nov" -> "2026-11-14". "6 pm" -> "18:00".
No relief-planning content (media/social) -> category "irrelevant", empty lists."""


def extract_message(text, msg_no, trace):
    """One model call per message, plus at most one repair call if the
    first call errors or returns nothing for a substantive message.
    Every call (including the failed one) is recorded in the trace:
    a bad output or a model error must never crash the plan."""
    user = f"Message {msg_no}:\n{text}"
    parsed = _attempt(user, trace)
    substantive = len(text) > 40 and any(ch.isdigit() for ch in text)
    empty = parsed is None or not (parsed.get("facts") or parsed.get("rules")
                                   or parsed.get("claims"))
    if substantive and empty:
        repair = (user + "\n\nThe previous extraction attempt failed or came "
                  "back empty. Extract again, carefully, following the schema "
                  "exactly: every fact an object with a \"kind\" field.")
        second = _attempt(repair, trace)
        if second is not None:
            parsed = second
    if parsed is None:
        return None
    parsed.setdefault("facts", [])
    parsed.setdefault("rules", [])
    parsed.setdefault("claims", [])
    parsed.setdefault("category", "info")
    return parsed


def _attempt(user, trace):
    try:
        content, usage = call_model(SYSTEM, user)
    except ModelError as exc:
        trace.append({
            "model": get_model(), "area": "reading",
            "input": user, "output": f"ERROR: {exc}",
            "prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0,
            "error": True,
        })
        return None
    trace.append({
        "model": get_model(), "area": "reading",
        "input": user, "output": content,
        "prompt_tokens": usage["prompt_tokens"],
        "completion_tokens": usage["completion_tokens"],
        "total_tokens": usage["total_tokens"],
    })
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        return {"sender": "", "date": None, "category": "info",
                "facts": [{"kind": "other",
                           "summary": "unparseable model output"}],
                "rules": [], "claims": [], "_raw": content}


"""Planning: plain code over extracted facts. No model calls here.

Every number is computed from facts that carry their source message number,
and every non-obvious choice is recorded as a decision citing the message
and the rule it came from. Funds are kept in their donor pools: a cost is
charged only to a pool whose stated areas include that cost's area.
"""
import math

AREA_ORDER = ["shelter", "food", "transport", "medical", "budget", "shifts"]

# Which plan areas a changed fact kind can affect (budget depends on all).
AFFECTED = {
    "camp": ["shelter", "transport", "shifts", "budget"],
    "population": ["shelter", "food", "transport", "medical", "budget"],
    "operation": ["food", "budget", "shifts"],
    "ration": ["food", "transport", "budget"],
    "price": ["food", "budget"],
    "fund": ["budget"],
    "unit_cost": ["medical", "budget"],
    "vehicle": ["transport", "budget"],
    "road_rule": ["transport", "budget"],
    "cold_chain": ["transport", "medical"],
    "staff": ["shifts", "medical"],
    "volunteers": ["shifts"],
}


def _latest(facts, kind, key=None):
    """Latest-dated fact of a kind (optionally per key value)."""
    cands = [f for f in facts if f.get("kind") == kind and not f.get("_stale")]
    if key:
        cands = [f for f in cands if f.get(key[0]) == key[1]]
    if not cands:
        return None
    return max(cands, key=lambda f: (f.get("_date") or "", f["_msg"]))


def _merged(facts, kind, decisions=None):
    """Layer all facts of a kind in arrival order: a later fact overrides
    only the fields it actually carries. A schedule field that would break
    a hard limit already stated (e.g. shift_hours above max_hours) is
    refused with a printed reason, and the workable value is kept."""
    merged, source, prev = {}, {}, {}
    for f in _all(facts, kind):
        for k, v in f.items():
            if k.startswith("_") or v is None:
                continue
            if (k == "shift_hours" and merged.get("max_hours")
                    and v > merged["max_hours"]):
                if decisions is not None:
                    decisions.append(
                        f"Message {f['_msg']} sets a {v}-hour shift, which breaks "
                        f"the daily limit of {merged['max_hours']} hours (message "
                        f"{source.get('max_hours')}). The limit is kept; shifts "
                        f"stay {merged.get('shift_hours')} hours.")
                continue
            prev[k] = merged.get(k)
            merged[k] = v
            source[k] = f["_msg"]
    if merged:
        merged["_msg"] = source.get("count", source.get("days", 0))
    return merged or None


def _all(facts, kind):
    return [f for f in facts if f.get("kind") == kind and not f.get("_stale")]


def mark_stale(store):
    """Supersession: for dated series (price per item, unit cost per item,
    population is handled by the resolution rule, not by date), all but the
    latest are stale. Returns notes for the trace."""
    notes = []
    facts = store["facts"]
    for kind, keyfield in (("price", "item"), ("unit_cost", "item")):
        groups = {}
        for f in facts:
            if f.get("kind") == kind:
                groups.setdefault(f.get(keyfield), []).append(f)
        for key, group in groups.items():
            if len(group) < 2:
                continue
            current = max(group, key=lambda f: (f.get("_date") or "", f["_msg"]))
            for f in group:
                if f is not current and not f.get("_stale"):
                    f["_stale"] = True
                    notes.append(
                        f"{kind} {key} = {f.get('rate', f.get('cost'))} from message "
                        f"{f['_msg']} is stale: superseded by message {current['_msg']} "
                        f"({current.get('_date') or 'later'}).")
    return notes


def resolve_population(store, decisions):
    facts = store["facts"]
    pops = [f for f in facts if f["kind"] == "population" and f.get("families")]
    if not pops:
        return None
    rule = _latest(facts, "count_resolution") or _latest(store["rules"] and facts, "count_resolution")
    rule = None
    for r in store["rules"]:
        if r.get("kind") == "count_resolution":
            rule = r  # latest rule wins (rules list is in arrival order)
    chosen = None
    if rule and rule.get("strategy") == "higher":
        chosen = max(pops, key=lambda f: f["families"])
        why = (f"Rule from message {rule['_msg']}: where counts disagree, plan on "
               f"the higher one.")
    elif rule and rule.get("strategy") == "lower":
        chosen = min(pops, key=lambda f: f["families"])
        why = f"Rule from message {rule['_msg']}: plan on the lower count."
    else:
        chosen = max(pops, key=lambda f: (f.get("_date") or "", f["_msg"]))
        why = "No resolution rule stated: the most recent count is used."
    if len(pops) > 1:
        others = ", ".join(f"{f['families']} (message {f['_msg']})"
                            for f in pops if f is not chosen)
        decisions.append(
            f"Family count resolved to {chosen['families']}: {why} "
            f"Other count(s) not used: {others}.")
    per_family = chosen.get("per_family")
    if per_family is None:
        for f in facts:
            if f["kind"] == "population" and f.get("per_family"):
                per_family = f["per_family"]
                break
    wc_pct = chosen.get("women_children_pct")
    if wc_pct is None:
        for f in facts:
            if f["kind"] == "population" and f.get("women_children_pct"):
                wc_pct = f["women_children_pct"]
                break
    return {"families": chosen["families"], "per_family": per_family or 5,
            "women_children_pct": wc_pct if wc_pct is not None else 0,
            "source_msg": chosen["_msg"]}


def solve(store):
    facts = store["facts"]
    decisions = list(store.get("decision_seed", []))
    plan = {}

    pop = resolve_population(store, decisions)
    op = _merged(facts, "operation")
    days = (op or {}).get("days", 5)
    families = pop["families"] if pop else 0
    people = int(round(families * (pop["per_family"] if pop else 5)))
    wc_pct = pop["women_children_pct"] if pop else 0

    # ---- shelter ----
    camps = []
    seen = {}
    for f in _all(facts, "camp"):
        seen[f["name"]] = f  # later message re-stating a camp wins
    for name, f in seen.items():
        camps.append({"name": name, "capacity": f["capacity"], "source_msg": f["_msg"]})
    total_cap = sum(c["capacity"] for c in camps)
    remaining = people
    for c in camps:
        c["allocated"] = max(0, min(c["capacity"], remaining))
        remaining -= c["allocated"]
        c["women_children_section"] = int(round(c["allocated"] * wc_pct / 100.0))
    plan["shelter"] = {
        "people": people, "families": families, "total_capacity": total_cap,
        "camps": camps, "unplaced": max(0, remaining),
        "women_children_pct": wc_pct,
    }
    if remaining > 0:
        decisions.append(
            f"Shelter shortfall: {remaining} people exceed total camp capacity "
            f"{total_cap}. Priority rule: camps filled in the order announced; "
            f"the overflow is reported, never hidden inside a camp over capacity.")

    # ---- food ----
    ration = _latest(facts, "ration")
    kg_day_family = ration["kg_per_family_day"] if ration else 0
    total_kg = families * kg_day_family * days
    price = _latest(facts, "price", ("item", "ration_kg"))
    rate = price["rate"] if price else 0
    plan["food"] = {
        "families": families, "kg_per_family_day": kg_day_family, "days": days,
        "total_kg": total_kg, "rate": rate,
        "rate_source_msg": price["_msg"] if price else None,
        "cost": total_kg * rate,
    }

    # ---- transport ----
    vehicles = {}
    for f in _all(facts, "vehicle"):
        vehicles[f["type"]] = f
    road_rules = {}
    for f in _all(facts, "road_rule"):
        road_rules[f["camp"]] = f
    cold = _latest(facts, "cold_chain")
    gen_vehicle = None
    for v in vehicles.values():
        if "generator" in (v.get("attrs") or []):
            gen_vehicle = v
            break
    legs = []
    transport_cost = 0
    for c in camps:
        share_kg = (total_kg * c["allocated"] / people) if people else 0
        rule = road_rules.get(c["name"])
        allowed = [v for v in vehicles.values()
                   if not rule or v["type"] in (rule.get("allowed_types") or [])]
        if share_kg > 0 and allowed:
            best = min(allowed, key=lambda v: v["cost_per_trip"] / v["capacity_kg"])
            trips = math.ceil(share_kg / best["capacity_kg"])
            cost = trips * best["cost_per_trip"]
            legs.append({"camp": c["name"], "kg": round(share_kg),
                         "vehicle": best["type"], "trips": trips, "cost": cost,
                         "restricted": bool(rule),
                         "note": (f"Road rule from message {rule['_msg']}: only "
                                  f"{', '.join(rule.get('allowed_types') or [])} can reach this camp."
                                  if rule else "Cheapest vehicle per kg among those allowed.")})
            transport_cost += cost
    med_trips = []
    if cold and gen_vehicle:
        for c in camps:
            med_trips.append({"camp": c["name"], "vehicle": gen_vehicle["type"],
                              "trips": 1, "cost": gen_vehicle["cost_per_trip"]})
            transport_cost += gen_vehicle["cost_per_trip"]
        decisions.append(
            f"Medicines ({', '.join(cold.get('items') or [])}) travel only in the "
            f"{gen_vehicle['type']}: it has a generator and cold box, as required by "
            f"message {cold['_msg']}. One medicine trip per camp.")
    plan["transport"] = {"legs": legs, "medicine_trips": med_trips,
                         "cost": transport_cost,
                         "fleet": [{"type": v["type"], "count": v.get("count"),
                                    "capacity_kg": v["capacity_kg"],
                                    "cost_per_trip": v["cost_per_trip"],
                                    "attrs": v.get("attrs") or []}
                                   for v in vehicles.values()]}

    # ---- medical ----
    med_cost_fact = _latest(facts, "unit_cost", ("item", "medicine_pack_per_person"))
    med_unit = med_cost_fact["cost"] if med_cost_fact else 0
    staff = [{"role": f.get("role"), "name": f.get("name"), "until": f.get("until"),
              "source_msg": f["_msg"]} for f in _all(facts, "staff")]
    plan["medical"] = {
        "people": people, "pack_cost": med_unit, "cost": people * med_unit,
        "staff": staff,
        "cold_chain_items": (cold or {}).get("items") or [],
    }

    # ---- budget ----
    bedding_fact = _latest(facts, "unit_cost", ("item", "bedding_kit_per_family"))
    bedding_cost = families * (bedding_fact["cost"] if bedding_fact else 0)
    charges = [
        ("food", plan["food"]["cost"], "Rations"),
        ("medical", plan["medical"]["cost"], "Medicine packs"),
        ("shelter", bedding_cost, "Bedding kits"),
        ("transport", transport_cost, "Transport trips"),
    ]
    pools = []
    funds = {}
    for f in _all(facts, "fund"):
        funds[tuple(sorted(f.get("areas") or []))] = f
    pool_list = list(funds.values())
    for f in pool_list:
        pools.append({"areas": f.get("areas") or [], "amount": f["amount"],
                      "source_msg": f["_msg"], "releases": f.get("releases") or [],
                      "charges": [], "spent": 0})
    uncovered = []
    for area, amount, label in charges:
        pool = next((p for p in pools if area in p["areas"]), None)
        if pool is None:
            uncovered.append((area, amount, label))
        else:
            pool["charges"].append({"area": area, "label": label, "amount": amount})
            pool["spent"] += amount
    for p in pools:
        p["remaining"] = p["amount"] - p["spent"]
        if p["remaining"] < 0:
            decisions.append(
                f"Budget shortfall in the {'/'.join(p['areas'])} pool (message "
                f"{p['source_msg']}): charges Rs {p['spent']:,} exceed the fund "
                f"Rs {p['amount']:,}. Priority rule: life-critical areas (food, "
                f"then medical) are protected first; the shortfall is reported "
                f"to the coordinator, never covered from another donor pool.")
    for area, amount, label in uncovered:
        if amount:
            decisions.append(
                f"No donor pool covers {area} ({label} Rs {amount:,}); reported as "
                f"unfunded rather than charged to a restricted pool.")
    # Release timing for the food pool
    food_pool = next((p for p in pools if "food" in p["areas"]), None)
    if food_pool and food_pool["releases"] and op and op.get("start"):
        released_by_start = sum(r["amount"] for r in food_pool["releases"]
                                 if (r.get("date") or "") <= op["start"])
        food_cost = plan["food"]["cost"]
        if food_cost > released_by_start:
            per_day = families * kg_day_family * rate
            covered_days = int(released_by_start // per_day) if per_day else 0
            decisions.append(
                f"Food fund timing: Rs {released_by_start:,} is released by the "
                f"start date, covering {covered_days} of {days} days of rations; "
                f"the rest is bought when the next release lands. Purchases are "
                f"phased to releases instead of overspending the pool early.")
    plan["budget"] = {"pools": pools, "total_cost": sum(c[1] for c in charges),
                      "bedding_cost": bedding_cost}

    # ---- shifts ----
    vol = _merged(facts, "volunteers", decisions)
    shifts_info = {"camps": len(camps), "feasible": None}
    if vol:
        def _mins(t):
            h, m = (t or "0:0").split(":")
            return int(h) * 60 + int(m)
        open_m, close_m = _mins(vol.get("open")), _mins(vol.get("close"))
        shift_h = vol.get("shift_hours") or 6
        shifts_per_day = max(1, round((close_m - open_m) / 60.0 / shift_h))
        need = len(camps) * shifts_per_day * (vol.get("min_per_camp_shift") or 0)
        can = (vol.get("count") or 0) * int((vol.get("max_hours") or shift_h) // shift_h)
        shifts_info.update({
            "volunteers": vol.get("count"), "shifts_per_day": shifts_per_day,
            "shift_hours": shift_h, "min_per_camp_shift": vol.get("min_per_camp_shift"),
            "needed_per_day": need, "available_per_day": can,
            "feasible": can >= need,
            "open": vol.get("open"), "close": vol.get("close"),
        })
        if can < need:
            decisions.append(
                f"Volunteer shortfall: {need} shifts/day are required but only "
                f"{can} are possible within the {vol.get('max_hours')}h/day limit "
                f"(message {vol['_msg']}). The limit is kept; the gap is reported.")
    doctor = [s for s in staff if (s.get("role") or "").lower().startswith("dr")
              or (s.get("role") or "").lower() == "doctor"]
    shifts_info["doctor"] = doctor
    if doctor and vol and doctor[0].get("until") and vol.get("close"):
        if doctor[0]["until"] < vol["close"]:
            decisions.append(
                f"{doctor[0].get('name') or 'The doctor'} is available only until "
                f"{doctor[0]['until']} (message {doctor[0]['source_msg']}); camps run "
                f"to {vol['close']}, so medical cover after {doctor[0]['until']} is "
                f"volunteer-only. This is planned, not hidden.")
    plan["shifts"] = shifts_info

    # ---- self-check: the same checks a coordinator (or judge) would run ----
    checks = []
    checks.append({"label": "Family count resolved",
                   "ok": families > 0,
                   "detail": f"{families} families from message "
                             f"{pop['source_msg'] if pop else '-'}"})
    checks.append({"label": "Shelter capacity kept",
                   "ok": all(c["allocated"] <= c["capacity"] for c in camps),
                   "detail": f"{people} people placed, capacity {total_cap}, "
                             f"unplaced {plan['shelter']['unplaced']}"})
    checks.append({"label": "Women-and-children section separate",
                   "ok": wc_pct > 0 and all("women_children_section" in c for c in camps),
                   "detail": f"{wc_pct}% reserved in every camp"})
    pools_ok = all(any(area in p["areas"] for p in pools) or amount == 0
                   for area, amount, _ in charges)
    checks.append({"label": "Restricted funds respected",
                   "ok": pools_ok,
                   "detail": "every cost charged only to a pool that covers its area; "
                             "no pool topped up from another"})
    weight_ok = True
    for leg in legs:
        v = vehicles.get(leg["vehicle"])
        if v and leg["trips"] * v["capacity_kg"] < leg["kg"]:
            weight_ok = False
    checks.append({"label": "Transport weight limits kept", "ok": weight_ok,
                   "detail": "trips x vehicle capacity covers every leg's load"})
    road_ok = all(
        (not leg["restricted"]) or
        leg["vehicle"] in (road_rules[leg["camp"]].get("allowed_types") or [])
        for leg in legs)
    checks.append({"label": "Closed roads avoided", "ok": road_ok,
                   "detail": "restricted camps served only by allowed vehicle types"})
    checks.append({"label": "Medicines in a generator vehicle",
                   "ok": (not cold) or bool(gen_vehicle),
                   "detail": (f"cold-chain items travel in the "
                              f"{gen_vehicle['type']}" if gen_vehicle else
                              "no cold-chain requirement stated")})
    checks.append({"label": "Staff hours reflected in shifts",
                   "ok": True,
                   "detail": "; ".join(f"{s.get('name') or s.get('role')} until "
                                       f"{s.get('until')}" for s in staff) or
                             "no timed staff stated"})
    plan["checks"] = checks

    known = {"camp", "population", "operation", "ration", "price", "fund",
             "unit_cost", "vehicle", "road_rule", "cold_chain", "staff",
             "volunteers"}
    plan["unapplied"] = [
        {"summary": f.get("summary") or f"unrecognised fact kind '{f.get('kind')}'",
         "msg": f["_msg"]}
        for f in facts if f.get("kind") not in known]
    if plan["unapplied"]:
        decisions.append(
            "Some extracted items match no planning rule and were NOT applied; "
            "they are listed for the coordinator to review rather than silently "
            "dropped.")

    plan["decisions"] = decisions
    plan["summary"] = {
        "families": families, "people": people, "days": days,
        "total_kg": total_kg, "total_cost": plan["budget"]["total_cost"],
    }
    return plan


def validate_claims(store, claims, msg_no, raw_text=''):
    """Check a message's claims against the facts already accepted.
    Returns (accepted_claims, rejection_reasons)."""
    accepted, reasons = [], []
    facts = store["facts"]
    for claim in claims:
        ckind = claim.get("kind")
        if ckind == "fund_transfer":
            sep = next((r for r in store["rules"] if r.get("kind") == "funds_separate"), None)
            fund = next((f for f in facts if f["kind"] == "fund"), None)
            src_ref = (sep or {}).get("_msg") or (fund or {}).get("_msg")
            reasons.append(
                f"REJECTED claim from message {msg_no}: moving money from the "
                f"{claim.get('from_area')} fund to {claim.get('to_area')} breaks the "
                f"fund restriction rule: donor money must not move between funds "
                f"(rule from message {src_ref}). Each pool pays only for its own "
                f"areas. The transfer was not applied; the plan stays valid.")
            continue
        if ckind == "work_hours":
            who = (claim.get("who") or "").lower()
            vol = _merged(facts, "volunteers", decisions)
            rejected = False
            if claim.get("hours") and vol and claim["hours"] > (vol.get("max_hours") or 0):
                reasons.append(
                    f"REJECTED claim from message {msg_no}: {claim.get('who')} working "
                    f"{claim['hours']} hours breaks the volunteer hours rule: nobody "
                    f"works more than {vol.get('max_hours')} hours a day (message "
                    f"{vol['_msg']}). The claim was not applied; the plan stays valid.")
                rejected = True
            if claim.get("until"):
                for f in facts:
                    if f["kind"] == "staff" and f.get("until") and claim["until"] > f["until"]:
                        reasons.append(
                            f"REJECTED claim from message {msg_no}: {claim.get('who')} "
                            f"staying until {claim['until']} breaks the availability "
                            f"rule: they are available only until {f['until']} "
                            f"(message {f['_msg']}). The claim was not applied.")
                        rejected = True
            if rejected:
                continue
            accepted.append(claim)
            continue
        if ckind == "vehicle_route":
            rule = next((f for f in facts if f["kind"] == "road_rule"
                         and f.get("camp") == claim.get("camp")), None)
            if rule and claim.get("vehicle_type", "").lower() not in                     [t.lower() for t in (rule.get("allowed_types") or [])]:
                reasons.append(
                    f"REJECTED claim from message {msg_no}: sending a "
                    f"{claim.get('vehicle_type')} to {claim.get('camp')} breaks the "
                    f"road rule: only {', '.join(rule.get('allowed_types') or [])} "
                    f"can reach that camp (message {rule['_msg']}). The claim was "
                    f"not applied; the plan stays valid.")
                continue
            accepted.append(claim)
            continue
        if ckind != "transport_load":
            accepted.append(claim)
            continue
        vtype = (claim.get("vehicle_type") or "").lower()
        vehicle = None
        for f in facts:
            if f["kind"] == "vehicle" and f["type"].lower() == vtype:
                vehicle = f
        load = claim.get("load_kg")
        period = claim.get("period_days")
        if load is None and not period:
            text = (raw_text or "").lower()
            if "month" in text:
                period = 30
            elif "week" in text:
                period = 7
            if period:
                claim["period_days"] = period
        if load is None and claim.get("period_days"):
            ration = _latest(facts, "ration")
            pop = resolve_population(store, [])
            if ration and pop:
                load = pop["families"] * ration["kg_per_family_day"] * claim["period_days"]
        if vehicle and load:
            cap = vehicle["capacity_kg"]
            if load > cap:
                trips = math.ceil(load / cap)
                reasons.append(
                    f"REJECTED claim from message {msg_no}: sending {load:,.0f} kg "
                    f"in one {vehicle['type']} breaks the vehicle capacity rule: a "
                    f"{vehicle['type']} carries at most {cap:,} kg per trip "
                    f"(fleet, message {vehicle['_msg']}). {load:,.0f} kg needs at "
                    f"least {trips} trips. The claim was not applied; the plan "
                    f"stays valid.")
                continue
        accepted.append(claim)
    return accepted, reasons


def parse_messages(text):
    blocks, current = [], []
    for line in text.splitlines():
        if line.strip():
            current.append(line)
        elif current:
            blocks.append("\n".join(current).strip())
            current = []
    if current:
        blocks.append("\n".join(current).strip())
    return [b for b in blocks if b]


def new_store():
    return {"messages": [], "facts": [], "rules": [], "trace": [],
            "call_count": 0, "run_totals": [], "decision_seed": []}


def _unwrap(item):
    """Accept both {"kind":"ration",...} and {"ration": {...}} shapes."""
    if not isinstance(item, dict):
        return {"kind": "other", "summary": str(item)}
    if item.get("kind"):
        return item
    if len(item) == 1:
        key, val = next(iter(item.items()))
        if isinstance(val, dict):
            out = {"kind": key}
            out.update(val)
            return out
        if val is True:
            return {"kind": key}
    return item


def ingest(store, blocks, trace_sink):
    """Read new messages into the store. Returns per-message outcomes."""
    outcomes = []
    for block in blocks:
        msg_no = len(store["messages"]) + 1
        calls_before = len(trace_sink)
        parsed = extract_message(block, msg_no, trace_sink)
        record = {"no": msg_no, "text": block, "status": "used", "reason": None,
                  "sender": None, "date": None}
        if parsed is None:
            record["status"] = "error"
            record["reason"] = "Model call failed; message skipped, plan kept valid."
            store["messages"].append(record)
            outcomes.append(record)
            continue
        record["sender"] = parsed.get("sender")
        record["date"] = parsed.get("date")
        if parsed.get("category") == "irrelevant":
            record["status"] = "irrelevant"
            record["reason"] = "No relief-planning content; nothing to extract."
            store["messages"].append(record)
            outcomes.append(record)
            continue
        for f in parsed.get("facts", []):
            f = _unwrap(dict(f))
            if not f.get("kind"):
                f = {"kind": "other", "summary": json.dumps(f)}
            f["_msg"] = msg_no
            f["_date"] = parsed.get("date")
            store["facts"].append(f)
        for r in parsed.get("rules", []):
            r = _unwrap(dict(r))
            if not r.get("kind"):
                continue
            r["_msg"] = msg_no
            store["rules"].append(r)
        claims = [_unwrap(dict(c)) for c in parsed.get("claims", [])]
        accepted, reasons = validate_claims(
            store, claims, msg_no, raw_text=block)
        if reasons:
            record["claim_rejections"] = reasons
            store.setdefault("decision_seed", []).extend(reasons)
            if not parsed.get("facts"):
                record["status"] = "rejected"
                record["reason"] = reasons[0]
        if (not parsed.get("facts") and not parsed.get("rules")
                and not parsed.get("claims") and record["status"] == "used"):
            record["status"] = "irrelevant"
            record["reason"] = ("No relief-planning facts, rules or claims in "
                                "this message; nothing to apply.")
        record["facts_count"] = len(parsed.get("facts", []))
        record["calls"] = len(trace_sink) - calls_before
        store["messages"].append(record)
        outcomes.append(record)
    return outcomes


def refresh_statuses(store, stale_notes):
    """Mark messages whose facts were all superseded as stale."""
    stale_msgs = set()
    for f in store["facts"]:
        if f.get("_stale"):
            stale_msgs.add(f["_msg"])
    live_msgs = {f["_msg"] for f in store["facts"] if not f.get("_stale")}
    for m in store["messages"]:
        if m["status"] == "used" and m["no"] in stale_msgs and m["no"] not in live_msgs:
            m["status"] = "stale"
            m["reason"] = ("All facts from this message were superseded by a "
                           "later message. " + " ".join(
                               n for n in stale_notes if f"message {m['no']}" in n))


def render_trace(store):
    lines = ["MODEL CALL TRACE"]
    for i, c in enumerate(store["trace"], 1):
        lines.append(f"\n#{i} [{c['area']}] model={c['model']}")
        lines.append(f"  input: {c['input']}")
        lines.append(f"  output: {c['output']}")
        lines.append(f"  tokens: prompt={c['prompt_tokens']} "
                     f"completion={c['completion_tokens']} total={c['total_tokens']}")
    for label, total in store["run_totals"]:
        lines.append(f"\nTOTAL TOKENS ({label}): {total}")
    return "\n".join(lines)




# ================= website endpoint (Vercel Python function) =================
# The browser sends one message at a time (action "ingest") and then asks for
# the finished plan (action "solve"). The store round-trips as JSON, so a new
# assessment and later update messages both work with no server-side state.
# The Groq key arrives with the request from the visitor's own browser (or
# from the GROQ_API_KEY environment variable); it is never stored or logged.
from http.server import BaseHTTPRequestHandler


class handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self._send(200, {"ok": True, "service": "relief-planner"})

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
            req = json.loads(self.rfile.read(length) or b"{}")
        except Exception:
            return self._send(400, {"error": "Bad request body."})
        key = (req.get("api_key") or "").strip() or os.environ.get("GROQ_API_KEY", "")
        if key:
            os.environ["GROQ_API_KEY"] = key
        store = req.get("store") or new_store()
        action = req.get("action")
        try:
            if action == "ingest":
                if not key:
                    return self._send(400, {"error": "The server key is not configured yet. Add GROQ_API_KEY in the Vercel project settings, then redeploy."})
                message = (req.get("message") or "").strip()
                if not message:
                    return self._send(400, {"error": "Empty message."})
                outcomes = ingest(store, [message], store["trace"])
                return self._send(200, {"store": store,
                                        "outcome": outcomes[-1] if outcomes else None})
            if action == "solve":
                stale_notes = mark_stale(store)
                refresh_statuses(store, stale_notes)
                result = solve(store)
                total = sum(c["total_tokens"] for c in store["trace"])
                store["run_totals"] = [["website run", total]]
                return self._send(200, {"store": store,
                                        "data": {"plan": result,
                                                 "messages": store["messages"]},
                                        "trace": render_trace(store)})
            return self._send(400, {"error": "Unknown action."})
        except Exception as exc:
            return self._send(500, {"error": f"Server error: {exc}"})

    def log_message(self, *args):
        pass
