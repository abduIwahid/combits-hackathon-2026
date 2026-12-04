#!/usr/bin/env python3
"""HackSphere flood-relief planner — ONE command for every message.

Usage:
    python run.py <messages.txt>

The same command takes the full message pack first, and single new
messages afterwards (the existing plan is updated). No flags, no hints,
no facts typed into code: every fact comes from the file you pass in.

The model is used only to READ messages (language). All arithmetic,
conflict resolution and validation are plain code. Every model call is
printed in the trace with the model's own reported token counts.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from extract import extract_message
import plan as planner

HERE = os.path.dirname(os.path.abspath(__file__))
STATE_PATH = os.path.join(HERE, "state.json")
OUT_DIR = os.path.join(HERE, "output")
UI_DATA = os.path.join(HERE, "..", "public", "data")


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
        accepted, reasons = planner.validate_claims(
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


def render_plan(plan, store):
    s = plan["summary"]
    lines = []
    lines.append("=" * 64)
    lines.append(f"RELIEF PLAN — {s['days']} days — {s['families']} families, "
                 f"{s['people']} people")
    lines.append("=" * 64)
    sh = plan["shelter"]
    lines.append("\nSHELTER")
    for c in sh["camps"]:
        lines.append(f"  {c['name']}: {c['allocated']}/{c['capacity']} people "
                     f"(msg {c['source_msg']}); women-and-children section: "
                     f"{c['women_children_section']}")
    lines.append(f"  Total capacity {sh['total_capacity']}; unplaced: {sh['unplaced']}")
    fd = plan["food"]
    lines.append("\nFOOD")
    lines.append(f"  Ration {fd['kg_per_family_day']} kg/family/day x {fd['families']} "
                 f"families x {fd['days']} days = {fd['total_kg']:,} kg")
    lines.append(f"  Rate Rs {fd['rate']}/kg (msg {fd['rate_source_msg']}) "
                 f"-> cost Rs {fd['cost']:,}")
    tr = plan["transport"]
    lines.append("\nTRANSPORT")
    for leg in tr["legs"]:
        lines.append(f"  {leg['camp']}: {leg['kg']:,} kg by {leg['vehicle']}, "
                     f"{leg['trips']} trip(s), Rs {leg['cost']:,}"
                     + (" [road-restricted]" if leg["restricted"] else ""))
    for mt in tr["medicine_trips"]:
        lines.append(f"  {mt['camp']}: medicines by {mt['vehicle']} (generator/cold "
                     f"box), {mt['trips']} trip(s), Rs {mt['cost']:,}")
    lines.append(f"  Transport total: Rs {tr['cost']:,}")
    md = plan["medical"]
    lines.append("\nMEDICAL")
    lines.append(f"  Medicine packs: {md['people']} people x Rs {md['pack_cost']} "
                 f"= Rs {md['cost']:,}")
    for st in md["staff"]:
        lines.append(f"  {st.get('name') or st.get('role')}: available until "
                     f"{st.get('until')} (msg {st['source_msg']})")
    if md["cold_chain_items"]:
        lines.append(f"  Cold chain (generator vehicle only): "
                     f"{', '.join(md['cold_chain_items'])}")
    bg = plan["budget"]
    lines.append("\nBUDGET (donor pools never mix)")
    for p in bg["pools"]:
        lines.append(f"  Pool [{'/'.join(p['areas'])}] Rs {p['amount']:,} "
                     f"(msg {p['source_msg']}): spent Rs {p['spent']:,}, "
                     f"remaining Rs {p['remaining']:,}")
        for ch in p["charges"]:
            lines.append(f"    - {ch['label']} ({ch['area']}): Rs {ch['amount']:,}")
    lines.append(f"  Total plan cost: Rs {bg['total_cost']:,}")
    sf = plan["shifts"]
    lines.append("\nVOLUNTEER SHIFTS")
    if sf.get("volunteers"):
        lines.append(f"  {sf['volunteers']} volunteers, {sf['shifts_per_day']} shifts/day "
                     f"of {sf['shift_hours']}h, camps open {sf['open']}-{sf['close']}")
        lines.append(f"  Needed {sf['needed_per_day']} shifts/day, available "
                     f"{sf['available_per_day']} -> "
                     f"{'FEASIBLE' if sf['feasible'] else 'SHORTFALL'}")
    for d in sf.get("doctor") or []:
        lines.append(f"  Doctor cover: {d.get('name')} until {d.get('until')} daily "
                     f"(msg {d['source_msg']})")
    lines.append("\nSELF-CHECK")
    for ch in plan.get("checks", []):
        lines.append(f"  [{'PASS' if ch['ok'] else 'FAIL'}] {ch['label']} — {ch['detail']}")
    if plan.get("unapplied"):
        lines.append("\nEXTRACTED BUT NOT APPLIED (coordinator review)")
        for u in plan["unapplied"]:
            lines.append(f"  - (msg {u['msg']}) {u['summary']}")
    lines.append("\nDECISIONS AND REASONS")
    for i, d in enumerate(plan["decisions"], 1):
        lines.append(f"  {i}. {d}")
    return "\n".join(lines)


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


def save_outputs(store, plan):
    os.makedirs(OUT_DIR, exist_ok=True)
    trace_text = render_trace(store)
    with open(os.path.join(OUT_DIR, "plan.json"), "w") as f:
        json.dump({"plan": plan, "messages": store["messages"]}, f, indent=1)
    with open(os.path.join(OUT_DIR, "trace.txt"), "w") as f:
        f.write(trace_text + "\n")
    with open(os.path.join(OUT_DIR, "messages.json"), "w") as f:
        json.dump(store["messages"], f, indent=1)
    try:
        os.makedirs(UI_DATA, exist_ok=True)
        for name in ("plan.json", "trace.txt", "messages.json"):
            with open(os.path.join(OUT_DIR, name)) as src, \
                    open(os.path.join(UI_DATA, name), "w") as dst:
                dst.write(src.read())
    except OSError:
        pass
    with open(STATE_PATH, "w") as f:
        json.dump(store, f, indent=1)
    return trace_text


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    with open(sys.argv[1]) as f:
        blocks = parse_messages(f.read())
    if not blocks:
        print("No messages found in the file.")
        return 1

    state_exists = os.path.exists(STATE_PATH)
    is_update = state_exists and len(blocks) < 4
    if is_update:
        with open(STATE_PATH) as f:
            store = json.load(f)
        mode = f"update {len(store['run_totals'])}"
    else:
        store = new_store()
        mode = "full run"

    calls_before = len(store["trace"])
    tokens_before = sum(c["total_tokens"] for c in store["trace"])
    outcomes = ingest(store, blocks, store["trace"])
    stale_notes = planner.mark_stale(store)
    store["decision_seed"] = list(store.get("decision_seed", []))
    refresh_statuses(store, stale_notes)

    changed_kinds = set()
    for o in outcomes:
        if o["status"] in ("used",):
            for f in store["facts"]:
                if f["_msg"] == o["no"]:
                    changed_kinds.add(f["kind"])
    affected = sorted({a for k in changed_kinds for a in planner.AFFECTED.get(k, [])},
                      key=planner.AREA_ORDER.index)

    plan = planner.solve(store)
    run_tokens = sum(c["total_tokens"] for c in store["trace"]) - tokens_before
    store["run_totals"].append((mode, run_tokens))
    trace_text = save_outputs(store, plan)

    print(render_plan(plan, store))
    if is_update:
        print(f"\nUPDATE SUMMARY: areas re-planned: "
              f"{', '.join(affected) if affected else 'none (plan unchanged)'}; "
              f"model calls this update: {len(store['trace']) - calls_before}")
    print("\n" + trace_text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
