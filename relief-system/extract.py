"""Reading: turn one raw message into structured facts with ONE model call.

The schema is the contract. Facts the solver does not recognise are kept in
"other" so nothing a sender said is silently dropped; the solver only acts
on kinds it understands, and every fact keeps its source message number.
"""
import json

from model import call_model, get_model, ModelError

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
