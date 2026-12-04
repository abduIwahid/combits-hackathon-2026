"use client";

import { useEffect, useState } from "react";

type Msg = {
  no: number; text: string; status: string; reason?: string | null;
  sender?: string | null; date?: string | null;
};

const STATUS_STYLE: Record<string, string> = {
  used: "bg-accent text-white",
  stale: "bg-amber-400 text-amber-950",
  rejected: "bg-red-500 text-white",
  irrelevant: "bg-slate-300 text-slate-700",
  error: "bg-red-700 text-white",
};

function rs(n: number) {
  return "Rs " + Math.round(n).toLocaleString("en-US");
}

export default function Home() {
  const [tab, setTab] = useState<"plan" | "trace" | "messages">("plan");
  const [data, setData] = useState<any>(null);
  const [trace, setTrace] = useState<string>("");
  const [error, setError] = useState<string>("");

  useEffect(() => {
    fetch("/data/plan.json")
      .then((r) => { if (!r.ok) throw new Error("no run yet"); return r.json(); })
      .then(setData)
      .catch(() => setError("No run yet. Run: python relief-system/run.py relief-system/sample_pack.txt"));
    fetch("/data/trace.txt").then((r) => r.text()).then(setTrace).catch(() => {});
  }, []);

  const plan = data?.plan;
  const messages: Msg[] = data?.messages || [];
  const s = plan?.summary;

  return (
    <main className="min-h-screen bg-soft text-ink">
      <header className="sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-5 py-3">
          <div className="text-lg font-extrabold tracking-tight">
            Flood Relief <span className="text-accent">Planner</span>
          </div>
          <span className="text-xs font-semibold text-muted">HackSphere 2026</span>
          <nav className="ml-auto flex gap-2">
            {(["plan", "trace", "messages"] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)}
                className={`rounded-full px-4 py-2 text-sm font-bold capitalize transition ${
                  tab === t ? "bg-accent text-white" : "bg-white text-ink ring-1 ring-line hover:ring-accent"}`}>
                {t}{t === "messages" ? ` (${messages.length})` : ""}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-6">
        {error && (
          <div className="rounded-2xl border border-line bg-white p-6 text-sm font-semibold text-muted">{error}</div>
        )}

        {plan && tab === "plan" && (
          <>
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                ["Families", s.families], ["People", s.people], ["Days", s.days],
                ["Ration needed", `${Math.round(s.total_kg).toLocaleString()} kg`],
                ["Total cost", rs(s.total_cost)],
              ].map(([k, v]) => (
                <div key={k as string} className="rounded-2xl border border-line bg-white p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-muted">{k}</div>
                  <div className="mt-1 text-xl font-extrabold">{v}</div>
                </div>
              ))}
            </section>

            <section className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-line bg-white p-5">
                <h2 className="font-extrabold">Shelter</h2>
                <p className="mt-1 text-xs font-semibold text-muted">
                  Capacity {plan.shelter.total_capacity} · unplaced {plan.shelter.unplaced} · women-and-children {plan.shelter.women_children_pct}%
                </p>
                {plan.shelter.camps.map((c: any) => (
                  <div key={c.name} className="mt-3 border-t border-line pt-3 text-sm">
                    <div className="flex justify-between font-bold"><span>{c.name}</span><span>{c.allocated}/{c.capacity}</span></div>
                    <div className="mt-1 h-2 overflow-hidden rounded bg-soft">
                      <div className="h-full bg-accent" style={{ width: `${(c.allocated / c.capacity) * 100}%` }} />
                    </div>
                    <div className="mt-1 text-xs text-muted">Women-and-children section: {c.women_children_section} · source msg {c.source_msg}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-line bg-white p-5">
                <h2 className="font-extrabold">Food</h2>
                <p className="mt-2 text-sm">
                  {plan.food.kg_per_family_day} kg/family/day × {plan.food.families} families × {plan.food.days} days
                  = <strong>{Math.round(plan.food.total_kg).toLocaleString()} kg</strong>
                </p>
                <p className="mt-1 text-sm">Rate {rs(plan.food.rate)}/kg (msg {plan.food.rate_source_msg}) → <strong>{rs(plan.food.cost)}</strong></p>
                <h2 className="mt-5 font-extrabold">Medical</h2>
                <p className="mt-2 text-sm">Medicine packs: {plan.medical.people} × {rs(plan.medical.pack_cost)} = <strong>{rs(plan.medical.cost)}</strong></p>
                {plan.medical.staff.map((st: any, i: number) => (
                  <p key={i} className="mt-1 text-sm">{st.name || st.role}: until {st.until} daily (msg {st.source_msg})</p>
                ))}
                {plan.medical.cold_chain_items?.length > 0 && (
                  <p className="mt-1 text-sm text-muted">Cold chain, generator vehicle only: {plan.medical.cold_chain_items.join(", ")}</p>
                )}
              </div>

              <div className="rounded-2xl border border-line bg-white p-5">
                <h2 className="font-extrabold">Transport</h2>
                {plan.transport.legs.map((l: any, i: number) => (
                  <p key={i} className="mt-2 text-sm">
                    <strong>{l.camp}:</strong> {Math.round(l.kg).toLocaleString()} kg by {l.vehicle}, {l.trips} trip(s), {rs(l.cost)}
                    {l.restricted && <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">road-restricted</span>}
                  </p>
                ))}
                {plan.transport.medicine_trips.map((l: any, i: number) => (
                  <p key={"m" + i} className="mt-1 text-sm text-muted">{l.camp}: medicines by {l.vehicle} (generator/cold box), {rs(l.cost)}</p>
                ))}
                <p className="mt-2 text-sm font-bold">Transport total: {rs(plan.transport.cost)}</p>
              </div>

              <div className="rounded-2xl border border-line bg-white p-5">
                <h2 className="font-extrabold">Budget — donor pools never mix</h2>
                {plan.budget.pools.map((p: any, i: number) => (
                  <div key={i} className="mt-3 border-t border-line pt-3 text-sm">
                    <div className="flex justify-between font-bold">
                      <span>[{p.areas.join("/")}] pool (msg {p.source_msg})</span><span>{rs(p.amount)}</span>
                    </div>
                    {p.charges.map((ch: any, j: number) => (
                      <div key={j} className="flex justify-between text-muted"><span>{ch.label}</span><span>{rs(ch.amount)}</span></div>
                    ))}
                    <div className={`flex justify-between font-bold ${p.remaining < 0 ? "text-red-600" : "text-accent-dark"}`}>
                      <span>Remaining</span><span>{rs(p.remaining)}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-line bg-white p-5 md:col-span-2">
                <h2 className="font-extrabold">Volunteer shifts</h2>
                {plan.shifts.volunteers ? (
                  <p className="mt-2 text-sm">
                    {plan.shifts.volunteers} volunteers · {plan.shifts.shifts_per_day} shifts/day of {plan.shifts.shift_hours}h · camps {plan.shifts.open}–{plan.shifts.close} ·
                    needed {plan.shifts.needed_per_day}/day, available {plan.shifts.available_per_day}/day →{" "}
                    <strong className={plan.shifts.feasible ? "text-accent-dark" : "text-red-600"}>
                      {plan.shifts.feasible ? "FEASIBLE" : "SHORTFALL"}
                    </strong>
                  </p>
                ) : <p className="mt-2 text-sm text-muted">No volunteer message yet.</p>}
                {(plan.shifts.doctor || []).map((d: any, i: number) => (
                  <p key={i} className="mt-1 text-sm">Doctor cover: {d.name} until {d.until} daily (msg {d.source_msg})</p>
                ))}
                <h3 className="mt-4 font-extrabold">Decisions and reasons</h3>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">
                  {plan.decisions.map((d: string, i: number) => <li key={i}>{d}</li>)}
                </ol>
              </div>
            </section>
          </>
        )}

        {tab === "trace" && (
          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="font-extrabold">Model call trace</h2>
            <pre className="mt-3 max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-xl bg-soft p-4 text-xs leading-relaxed">{trace || "No trace yet."}</pre>
          </section>
        )}

        {tab === "messages" && (
          <section className="grid gap-3">
            {messages.map((m) => (
              <article key={m.no} className="rounded-2xl border border-line bg-white p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold">#{m.no}</span>
                  <span className="text-sm font-bold">{m.sender || "Unknown sender"}</span>
                  <span className="text-xs font-semibold text-muted">{m.date || ""}</span>
                  <span className={`ml-auto rounded-full px-3 py-1 text-[11px] font-extrabold uppercase ${STATUS_STYLE[m.status] || "bg-slate-200"}`}>{m.status}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{m.text}</p>
                {m.reason && <p className="mt-2 rounded-lg bg-soft px-3 py-2 text-xs font-semibold">{m.reason}</p>}
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
