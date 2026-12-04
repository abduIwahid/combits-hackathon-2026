"use client";

import { useEffect, useState } from "react";

type Msg = {
  no: number; text: string; status: string; reason?: string | null;
  sender?: string | null; date?: string | null;
};

const STATUS_STYLE: Record<string, string> = {
  used: "bg-[#e8f2fe] text-[#2271d8]",
  stale: "bg-amber-100 text-amber-800",
  rejected: "bg-red-100 text-red-700",
  irrelevant: "bg-slate-100 text-slate-500",
  error: "bg-red-200 text-red-800",
};

function rs(n: number) {
  return "Rs " + Math.round(n).toLocaleString("en-US");
}

const NAV = [
  { id: "plan", label: "Plan", icon: "M4 5h16M4 12h16M4 19h10" },
  { id: "trace", label: "Trace", icon: "M8 6l-5 6 5 6M16 6l5 6-5 6" },
  { id: "messages", label: "Messages", icon: "M4 6h16v10H8l-4 4z" },
] as const;

export default function Home() {
  const [tab, setTab] = useState<(typeof NAV)[number]["id"]>("plan");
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
  const tokenTotal = (trace.match(/TOTAL TOKENS \(full run\): (\d+)/) || [])[1];

  return (
    <main className="min-h-screen bg-white text-ink">
      <div className="mx-auto flex max-w-[1200px] flex-col md:min-h-screen md:flex-row">
        {/* Sidebar */}
        <aside className="border-b border-line md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:border-b-0 md:border-r">
          <div className="flex items-center gap-2 px-5 pb-2 pt-5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round">
                <path d="M12 21c-4-3.5-8-6.6-8-11a8 8 0 0 1 16 0c0 4.4-4 7.5-8 11z" />
                <path d="M12 7v6M9 10h6" />
              </svg>
            </span>
            <div className="leading-tight">
              <div className="text-[15px] font-bold">relief planner</div>
              <div className="text-[11px] font-semibold text-faint">HackSphere 2026</div>
            </div>
          </div>
          <nav className="flex gap-1 px-3 pb-4 md:mt-4 md:flex-col">
            {NAV.map((n) => (
              <button key={n.id} onClick={() => setTab(n.id)}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-semibold transition ${
                  tab === n.id ? "bg-[#e8f2fe] text-accent-dark" : "text-muted hover:bg-soft"}`}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={n.icon} />
                </svg>
                {n.label}
                {n.id === "messages" && messages.length > 0 && (
                  <span className="ml-auto rounded-full bg-soft px-2 py-0.5 text-[11px] font-bold text-muted ring-1 ring-line">{messages.length}</span>
                )}
              </button>
            ))}
          </nav>
          {tokenTotal && (
            <div className="mx-3 mb-4 mt-auto hidden rounded-lg bg-soft p-3 md:block">
              <div className="text-[11px] font-bold uppercase tracking-wide text-faint">Full run tokens</div>
              <div className="text-lg font-bold text-accent-dark">{Number(tokenTotal).toLocaleString()}</div>
              <div className="text-[11px] font-medium text-muted">Model reads. Code plans.</div>
            </div>
          )}
        </aside>

        {/* Content */}
        <div className="min-w-0 flex-1 px-5 py-6 md:px-8">
          <header className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold leading-tight md:text-[32px]">
                {tab === "plan" ? "Relief plan" : tab === "trace" ? "Model call trace" : "Messages"}
              </h1>
              <p className="mt-1 text-sm text-muted">
                {tab === "plan" && "Five-day flood relief operation, planned from the message pack."}
                {tab === "trace" && "Every model call, numbered, with the model's own token counts."}
                {tab === "messages" && "Every message in the pack, flagged with what the system did with it."}
              </p>
            </div>
            {s && tab === "plan" && (
              <span className="rounded-full bg-[#e8f2fe] px-3 py-1 text-xs font-bold text-accent-dark">
                {s.families} families · {s.people} people · {s.days} days
              </span>
            )}
          </header>

          {error && <div className="aurora-card mt-6 p-4 text-sm font-semibold text-muted">{error}</div>}

          {plan && tab === "plan" && (
            <>
              <section className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[
                  ["Ration needed", `${Math.round(s.total_kg).toLocaleString()} kg`, "for all families, all days"],
                  ["Total plan cost", rs(s.total_cost), "across all donor pools"],
                  ["Camp capacity", `${plan.shelter.total_capacity} people`, `${plan.shelter.unplaced} unplaced`],
                  ["Volunteer shifts", plan.shifts.volunteers ? `${plan.shifts.available_per_day}/day` : "—", plan.shifts.feasible ? "requirement met" : "shortfall reported"],
                ].map(([k, v, sub]) => (
                  <div key={k} className="aurora-card p-4">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-faint">{k}</div>
                    <div className="mt-1 text-[22px] font-bold leading-none">{v}</div>
                    <div className="mt-1.5 text-xs font-medium text-muted">{sub}</div>
                  </div>
                ))}
              </section>

              <section className="mt-4 grid gap-4 lg:grid-cols-2">
                <div className="aurora-card p-4">
                  <h2 className="text-base font-bold">Shelter</h2>
                  <p className="mt-0.5 text-xs font-medium text-muted">Women-and-children section kept separate in every camp ({plan.shelter.women_children_pct}%)</p>
                  {plan.shelter.camps.map((c: any) => (
                    <div key={c.name} className="mt-4">
                      <div className="flex items-baseline justify-between text-sm">
                        <span className="font-semibold">{c.name}</span>
                        <span className="font-bold">{c.allocated}<span className="font-medium text-faint"> / {c.capacity}</span></span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-soft">
                        <div className="h-full rounded-full bg-accent" style={{ width: `${(c.allocated / c.capacity) * 100}%` }} />
                      </div>
                      <div className="mt-1 text-xs text-muted">Women-and-children: {c.women_children_section} · source msg {c.source_msg}</div>
                    </div>
                  ))}
                </div>

                <div className="aurora-card p-4">
                  <h2 className="text-base font-bold">Food</h2>
                  <p className="mt-2 text-sm">
                    {plan.food.kg_per_family_day} kg per family per day × {plan.food.families} families × {plan.food.days} days
                    = <strong>{Math.round(plan.food.total_kg).toLocaleString()} kg</strong>
                  </p>
                  <p className="mt-1 text-sm text-muted">Rate {rs(plan.food.rate)}/kg (msg {plan.food.rate_source_msg})</p>
                  <p className="mt-1 text-sm">Cost <strong>{rs(plan.food.cost)}</strong>, charged to the food pool only</p>
                  <h2 className="mt-5 text-base font-bold">Medical</h2>
                  <p className="mt-2 text-sm">Medicine packs: {plan.medical.people} people × {rs(plan.medical.pack_cost)} = <strong>{rs(plan.medical.cost)}</strong></p>
                  {plan.medical.staff.map((st: any, i: number) => (
                    <p key={i} className="mt-1 text-sm text-muted">{st.name || st.role}: at the camps until {st.until} daily (msg {st.source_msg})</p>
                  ))}
                  {plan.medical.cold_chain_items?.length > 0 && (
                    <p className="mt-1 text-sm text-muted">Cold chain ({plan.medical.cold_chain_items.join(", ")}): generator vehicle only</p>
                  )}
                </div>

                <div className="aurora-card p-4">
                  <h2 className="text-base font-bold">Transport</h2>
                  {plan.transport.legs.map((l: any, i: number) => (
                    <div key={i} className="mt-3 flex items-start justify-between gap-3 text-sm">
                      <div>
                        <span className="font-semibold">{l.camp}</span>
                        <span className="text-muted"> — {Math.round(l.kg).toLocaleString()} kg by {l.vehicle}, {l.trips} trip(s)</span>
                        {l.restricted && <span className="ml-2 whitespace-nowrap rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">road-restricted</span>}
                      </div>
                      <span className="shrink-0 font-bold whitespace-nowrap">{rs(l.cost)}</span>
                    </div>
                  ))}
                  {plan.transport.medicine_trips.map((l: any, i: number) => (
                    <div key={"m" + i} className="mt-2 flex justify-between text-sm text-muted">
                      <span>{l.camp} — medicines by {l.vehicle} (generator, cold box)</span><span className="shrink-0 font-semibold whitespace-nowrap text-ink">{rs(l.cost)}</span>
                    </div>
                  ))}
                  <div className="mt-3 flex justify-between border-t border-line pt-3 text-sm font-bold">
                    <span>Transport total</span><span>{rs(plan.transport.cost)}</span>
                  </div>
                </div>

                <div className="aurora-card p-4">
                  <h2 className="text-base font-bold">Budget</h2>
                  <p className="mt-0.5 text-xs font-medium text-muted">Donor pools never mix; each cost is charged only to its own pool</p>
                  {plan.budget.pools.map((p: any, i: number) => (
                    <div key={i} className="mt-4">
                      <div className="flex justify-between text-sm">
                        <span className="font-semibold capitalize">{p.areas.join(" / ")} pool <span className="font-medium text-faint">(msg {p.source_msg})</span></span>
                        <span className="font-bold">{rs(p.amount)}</span>
                      </div>
                      {p.charges.map((ch: any, j: number) => (
                        <div key={j} className="mt-1 flex justify-between text-sm text-muted"><span>{ch.label}</span><span>− {rs(ch.amount)}</span></div>
                      ))}
                      <div className={`mt-1 flex justify-between text-sm font-bold ${p.remaining < 0 ? "text-red-600" : "text-accent-dark"}`}>
                        <span>Remaining</span><span>{rs(p.remaining)}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="aurora-card p-4 lg:col-span-2">
                  <h2 className="text-base font-bold">Volunteer shifts</h2>
                  {plan.shifts.volunteers ? (
                    <p className="mt-2 text-sm">
                      {plan.shifts.volunteers} volunteers · {plan.shifts.shifts_per_day} shifts a day of {plan.shifts.shift_hours}h · camps open {plan.shifts.open}–{plan.shifts.close} ·
                      needed {plan.shifts.needed_per_day} shifts/day, available {plan.shifts.available_per_day} →{" "}
                      <strong className={plan.shifts.feasible ? "text-accent-dark" : "text-red-600"}>{plan.shifts.feasible ? "FEASIBLE" : "SHORTFALL"}</strong>
                    </p>
                  ) : <p className="mt-2 text-sm text-muted">No volunteer message yet.</p>}
                  {(plan.shifts.doctor || []).map((d: any, i: number) => (
                    <p key={i} className="mt-1 text-sm text-muted">Doctor cover: {d.name} until {d.until} daily (msg {d.source_msg}); after that, volunteer-only cover.</p>
                  ))}
                  <h3 className="mt-5 text-base font-bold">Decisions and reasons</h3>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-muted">
                    {plan.decisions.map((d: string, i: number) => <li key={i}>{d}</li>)}
                  </ol>
                </div>

                <div className="aurora-card p-4">
                  <h2 className="text-base font-bold">Self-check</h2>
                  <p className="mt-0.5 text-xs font-medium text-muted">The plan re-verified by code after every run and update</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {(plan.checks || []).map((ch: any, i: number) => (
                      <div key={i} className="flex items-start gap-2 text-sm">
                        <span className={`mt-0.5 rounded px-2 py-0.5 text-[11px] font-extrabold ${ch.ok ? "bg-[#e8f2fe] text-accent-dark" : "bg-red-100 text-red-700"}`}>{ch.ok ? "PASS" : "FAIL"}</span>
                        <span><strong>{ch.label}</strong> <span className="text-muted">— {ch.detail}</span></span>
                      </div>
                    ))}
                  </div>
                  {(plan.unapplied || []).length > 0 && (
                    <div className="mt-3 border-t border-line pt-3">
                      <h3 className="text-sm font-bold">Extracted but not applied — coordinator review</h3>
                      {plan.unapplied.map((u: any, i: number) => (
                        <p key={i} className="mt-1 text-sm text-muted">(msg {u.msg}) {u.summary}</p>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </>
          )}

          {tab === "trace" && (
            <section className="aurora-card mt-6 p-4">
              <pre className="max-h-[72vh] overflow-auto whitespace-pre-wrap rounded-lg bg-soft p-4 text-xs leading-relaxed text-ink">{trace || "No trace yet."}</pre>
            </section>
          )}

          {tab === "messages" && (
            <section className="mt-6 grid gap-4">
              {messages.map((m) => (
                <article key={m.no} className="aurora-card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">#{m.no}</span>
                    <span className="text-sm font-semibold">{m.sender || "Unknown sender"}</span>
                    <span className="text-xs font-medium text-faint">{m.date || ""}</span>
                    <span className={`ml-auto rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${STATUS_STYLE[m.status] || "bg-slate-100"}`}>{m.status}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{m.text}</p>
                  {m.reason && <p className="mt-2 rounded-lg bg-soft px-3 py-2 text-xs font-semibold text-ink">{m.reason}</p>}
                </article>
              ))}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
