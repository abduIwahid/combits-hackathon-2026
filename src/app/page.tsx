"use client";

import { useEffect, useRef, useState } from "react";

type Msg = {
  no: number; text: string; status: string; reason?: string | null;
  sender?: string | null; date?: string | null;
};

const STATUS_STYLE: Record<string, string> = {
  used: "bg-[#3e6b4f] text-[#f2e7c6]",
  stale: "bg-[#8a6d2f] text-[#fff6d8]",
  rejected: "bg-[#8e2323] text-[#f7e9be]",
  irrelevant: "bg-[#6b6257] text-[#f2e7c6]",
  error: "bg-[#8e2323] text-[#f7e9be]",
};

function rs(n: number) {
  return "Rs " + Math.round(n).toLocaleString("en-US");
}

const NAV = [
  { id: "plan", label: "I. The Plan" },
  { id: "trace", label: "II. The Trace" },
  { id: "messages", label: "III. Owl Post" },
  { id: "run", label: "IV. Run It Live" },
] as const;

function Snitch() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const st = { x: innerWidth * 0.72, y: 150, vx: 0, vy: 0, tx: innerWidth * 0.72, ty: 150, idle: 0 };
    const onMove = (e: PointerEvent) => { st.tx = e.clientX; st.ty = e.clientY; st.idle = 0; };
    addEventListener("pointermove", onMove, { passive: true });
    let raf = 0; let last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min((t - last) / 16.7, 3); last = t;
      st.idle += dt;
      if (st.idle > 280) {
        st.tx = innerWidth * (0.5 + Math.sin(t * 0.00021) * 0.36);
        st.ty = innerHeight * (0.3 + Math.cos(t * 0.00031) * 0.16);
      }
      // stiff spring + firm damping: the ball sits on the pointer, no trailing gap
      const k = 0.16 * dt, damp = Math.pow(0.68, dt);
      st.vx = (st.vx + (st.tx - st.x) * k) * damp;
      st.vy = (st.vy + (st.ty - st.y) * k) * damp;
      st.x += st.vx * dt; st.y += st.vy * dt;
      const bank = Math.max(-18, Math.min(18, st.vx * 0.8));
      el.style.transform = `translate(${st.x - 23}px, ${st.y - 17 + Math.sin(t * 0.006) * 1.2}px) rotate(${bank}deg)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); removeEventListener("pointermove", onMove); };
  }, []);
  return (
    <div id="snitch" ref={ref} aria-hidden="true">
      <span className="wing l" /><span className="ball" /><span className="wing r" />
    </div>
  );
}

function Candles() {
  const spots: Array<[string, string]> = [["6%", "18%"], ["13%", "52%"], ["86%", "16%"], ["92%", "48%"], ["46%", "8%"]];
  return (
    <>
      {spots.map(([l, t], i) => (
        <div key={i} className="candle" style={{ left: l, top: t, animationDelay: `${i * 0.55}s` }}>
          <div className="flame" /><div className="stick" />
        </div>
      ))}
    </>
  );
}

export default function Home() {
  const [tab, setTab] = useState<(typeof NAV)[number]["id"]>("plan");
  const [data, setData] = useState<any>(null);
  const [trace, setTrace] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState("");
  const [runErr, setRunErr] = useState("");
  const [hasStore, setHasStore] = useState(false);

  useEffect(() => {
    try {
      setHasStore(!!localStorage.getItem("relief_store"));
    } catch {}
  }, []);

  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>(".magnetic"));
    const offs = els.map((el) => {
      const move = (e: MouseEvent) => {
        const r = el.getBoundingClientRect();
        el.style.transform = `translate(${(e.clientX - (r.left + r.width / 2)) * 0.22}px, ${(e.clientY - (r.top + r.height / 2)) * 0.28}px)`;
      };
      const leave = () => { el.style.transform = ""; };
      el.addEventListener("mousemove", move);
      el.addEventListener("mouseleave", leave);
      return () => { el.removeEventListener("mousemove", move); el.removeEventListener("mouseleave", leave); };
    });
    return () => offs.forEach((f) => f());
  }, [tab, data, busy]);

  async function runLive(update: boolean) {
    setRunErr("");
    const blocks = draft.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    if (!blocks.length) { setRunErr("Paste at least one message, or upload a .txt pack."); return; }
    let store: any = null;
    if (update) {
      try { store = JSON.parse(localStorage.getItem("relief_store") || "null"); } catch {}
      if (!store) { setRunErr("No earlier run is saved in this browser — run a new assessment first."); return; }
    }
    try {
      for (let i = 0; i < blocks.length; i++) {
        setBusy(`Reading message ${i + 1} of ${blocks.length}…`);
        const r = await fetch("/api/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "ingest", store, message: blocks[i] }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Reading failed.");
        store = j.store;
      }
      setBusy("Planning…");
      const r = await fetch("/api/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "solve", store }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Planning failed.");
      try { localStorage.setItem("relief_store", JSON.stringify(j.store)); } catch {}
      setHasStore(true);
      setData(j.data);
      setTrace(j.trace);
      setBusy("");
      setDraft("");
      setTab("plan");
    } catch (e: any) {
      setBusy("");
      setRunErr(e?.message || "Something went wrong.");
    }
  }

  useEffect(() => {
    fetch("/data/plan.json")
      .then((r) => { if (!r.ok) throw new Error("no run yet"); return r.json(); })
      .then(setData)
      .catch(() => setError("No run yet. Run: python relief-system/run.py relief-system/sample_pack.txt"));
    fetch("/data/trace.txt").then((r) => r.text()).then(setTrace).catch(() => {});
  }, []);

  useEffect(() => {
    const els = document.querySelectorAll("[data-slide]");
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.08 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [data, tab]);

  const plan = data?.plan;
  const messages: Msg[] = data?.messages || [];
  const s = plan?.summary;
  const tokenTotal = (trace.match(/TOTAL TOKENS \(full run\): (\d+)/) || [])[1];
  const rejected = messages.filter((m) => m.status === "rejected");
  const areaCosts: Array<[string, number]> = (() => {
    const m = new Map<string, number>();
    (plan?.budget.pools || []).forEach((p: any) => (p.charges || []).forEach((c: any) => m.set(c.label, (m.get(c.label) || 0) + c.amount)));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  })();
  const maxArea = areaCosts[0]?.[1] || 1;
  const kgPerDay = plan ? plan.food.total_kg / plan.food.days : 0;

  return (
    <main className="min-h-screen">
      <Snitch />

      {/* ---------- night header ---------- */}
      <header className="night-bg relative overflow-hidden">
        <Candles />
        <nav className="relative z-10 mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-[clamp(1rem,4vw,2.5rem)] py-4">
          <div className="flex items-center gap-3">
            <svg width="38" height="38" viewBox="0 0 48 48" className="shrink-0" aria-hidden="true">
              <circle cx="24" cy="24" r="22" fill="#7a1f1f" />
              <circle cx="24" cy="24" r="17.5" fill="none" stroke="#e9c766" strokeDasharray="3 3" />
              <text x="24" y="31" textAnchor="middle" fontFamily="Georgia,serif" fontSize="16" fill="#f2e7c6">R</text>
            </svg>
            <div className="leading-tight">
              <div className="fell-sc text-[19px] tracking-wide text-goldbright">Flood Relief Planner</div>
              <div className="text-[13px] italic text-[#b9a87f]">reads the messages · plans in plain code</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-2 gap-y-1">
            {NAV.map((n) => (
              <button key={n.id} onClick={() => setTab(n.id)}
                className={`fell-sc cursor-pointer rounded-sm px-4 py-2 text-[15.5px] tracking-wide transition ${
                  tab === n.id ? "bg-[#c9a227] text-[#241a05]" : "text-[#efe3c0] hover:text-goldbright"}`}>
                {n.label}
                {n.id === "messages" && messages.length > 0 && <span className="ml-1.5 text-[13px] italic">({messages.length})</span>}
              </button>
            ))}
          </div>
        </nav>

        <div className="relative z-10 mx-auto max-w-[880px] px-5 pb-[clamp(1.8rem,5vh,3rem)] pt-[clamp(1.4rem,4vh,2.4rem)] text-center">
          <p className="fell text-[clamp(0.82rem,1.5vw,0.95rem)] italic tracking-[0.14em] text-[#d8c48d]">
            {tab === "plan" ? "TWELVE MESSAGES · FIVE DAYS · THREE CAMPS" : tab === "trace" ? "EVERY CALL, NUMBERED AND COUNTED" : tab === "run" ? "YOUR PACK, PLANNED LIVE" : "THE PACK, AS IT ARRIVED"}
          </p>
          <h1 className="fell-sc mt-2 text-[clamp(2.4rem,6.5vw,4rem)] leading-none text-[#efe3c0]" style={{ textShadow: "0 3px 0 rgba(0,0,0,.35)" }}>
            {tab === "plan" && <>The Relief <span className="goldline">Plan</span></>}
            {tab === "trace" && <>The <span className="goldline">Trace</span></>}
            {tab === "messages" && <>Owl <span className="goldline">Post</span></>}
            {tab === "run" && <>Run It <span className="goldline">Live</span></>}
          </h1>
          <p className="mx-auto mt-3 max-w-[620px] text-[clamp(1rem,1.6vw,1.15rem)] italic leading-relaxed text-[#cbbd93]">
            {tab === "plan" && "Every figure below is traced to the message it came from. The model only reads — the planning, the arithmetic and the refusals are plain code."}
            {tab === "trace" && "Nothing the model does is hidden. Each call is printed with its number, its one job, what went in, what came out, and what it cost."}
            {tab === "messages" && "Every message in the pack, flagged with what the system did with it — the stale, the conflicting and the irrelevant among them."}
            {tab === "run" && "No demo data. Paste or upload any real pack of messages and the engine plans it here — then send update messages and watch the plan change."}
          </p>

          {s && tab === "plan" && (
            <div className="mt-[clamp(1.6rem,4vh,2.6rem)] flex flex-wrap items-stretch justify-center gap-y-4">
              {[
                [`${Math.round(s.total_kg).toLocaleString()} kg`, "of rations, all days"],
                [rs(s.total_cost), "total plan cost"],
                [`${s.families} families`, `${s.people} people · ${s.days} days`],
                [`${plan.shelter.total_capacity} places`, `${plan.shelter.unplaced} unplaced`],
                ...(tokenTotal ? [[Number(tokenTotal).toLocaleString(), "tokens, counted openly"]] : []),
              ].map(([v, sub], i, arr) => (
                <div key={sub} className="flex items-stretch">
                  <div className="px-[clamp(0.8rem,2.4vw,1.8rem)] text-center">
                    <div className="fell-sc text-[clamp(1.4rem,3vw,2.1rem)] leading-none text-[#efe3c0]">{v}</div>
                    <div className="mt-1 text-[13px] italic text-[#afa077]">{sub}</div>
                  </div>
                  {i < arr.length - 1 && <div className="hidden w-px bg-[rgba(201,162,39,.35)] sm:block" />}
                </div>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* Scroll Text Marquee — ui-layouts #207, hand-rolled */}
      <div className="marquee" aria-hidden="true">
        <div className="track">
          {[0, 1].map((n) => (
            <span key={n}>The model only reads <i>✦</i> Plain code plans <i>✦</i> Every figure traced to its message <i>✦</i> Funds never mix <i>✦</i> Claims checked, refusals explained <i>✦</i> Shortfalls reported, never hidden <i>✦</i></span>
          ))}
        </div>
      </div>

      {/* ---------- parchment body ---------- */}
      <div key={tab} className="parchment-bg">
        <div className="mx-auto max-w-[1120px] px-[clamp(1.1rem,4vw,2.5rem)] py-[clamp(2rem,5vw,3.6rem)]">
          {error && <div className="hp-panel rise p-4 italic text-muted">{error}</div>}

          {plan && tab === "plan" && (
            <>
              {/* Dashboard — graphical view of the same figures */}
              <section className="stack-card" data-slide style={{ top: "10px", ["--sx" as any]: "-44px" }}>
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <h2 className="fell-sc text-[clamp(1.6rem,3.4vw,2.3rem)] text-accent-dark">The Dashboard</h2>
                  <p className="italic text-faint">the whole operation, drawn</p>
                </div>
                <div className="mt-6 grid gap-x-10 gap-y-9 lg:grid-cols-3">
                  <div>
                    <h3 className="fell-sc text-[1.15rem] text-accent-dark">Where the money sits</h3>
                    <div className="mt-4 flex flex-wrap gap-5">
                      {plan.budget.pools.map((p: any, i: number) => {
                        const C = 2 * Math.PI * 34;
                        const frac = p.amount > 0 ? (p.amount - p.remaining) / p.amount : 0;
                        return (
                          <div key={i} className="text-center">
                            <svg width="92" height="92" viewBox="0 0 92 92">
                              <circle cx="46" cy="46" r="34" fill="none" stroke="rgba(107,83,32,.18)" strokeWidth="10" />
                              <circle cx="46" cy="46" r="34" fill="none" stroke="#8c6d1f" strokeWidth="10" strokeLinecap="round" className="donut-arc"
                                style={{ strokeDasharray: `${frac * C} ${C}`, ["--dash" as any]: `${frac * C} ${C}`, animationDelay: `${i * 160}ms` }} transform="rotate(-90 46 46)" />
                              <text x="46" y="51" textAnchor="middle" fontFamily="Georgia,serif" fontSize="16" fill="#4a3410">{Math.round(frac * 100)}%</text>
                            </svg>
                            <p className="mt-1 max-w-[110px] text-[0.85rem] italic leading-tight text-faint">{p.areas.join(" / ")} spent</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <h3 className="fell-sc text-[1.15rem] text-accent-dark">Cost by area</h3>
                    <div className="mt-4 space-y-3.5">
                      {areaCosts.map(([label, amt], ai) => (
                        <div key={label}>
                          <div className="flex justify-between gap-2 text-[0.95rem]"><span className="capitalize">{label}</span><span className="font-bold">{rs(amt)}</span></div>
                          <div className="hp-bar mt-1"><div style={{ width: `${(amt / maxArea) * 100}%`, animationDelay: `${ai * 120}ms` }} /></div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h3 className="fell-sc text-[1.15rem] text-accent-dark">Ration build-up</h3>
                    <div className="mt-4 flex h-[120px] items-end gap-2.5">
                      {Array.from({ length: plan.food.days }, (_, d) => (
                        <div key={d} className="flex flex-1 flex-col items-center gap-1.5">
                          <span className="text-[0.8rem] font-bold">{Math.round(kgPerDay * (d + 1)).toLocaleString()}</span>
                          <div className="day-col w-full" style={{ height: `${((d + 1) / plan.food.days) * 74}px`, background: "repeating-linear-gradient(180deg,#8c6d1f 0 6px,#c9a227 6px 12px)", animationDelay: `${d * 130}ms` }} />
                          <span className="text-[0.8rem] italic text-faint">Day {d + 1}</span>
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-[0.88rem] italic text-faint">cumulative kg, {Math.round(kgPerDay).toLocaleString()} kg a day</p>
                  </div>
                </div>
              </section>

              {/* Shelter */}
              <section className="stack-card" data-slide style={{ top: "20px", ["--sx" as any]: "44px" }}>
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <h2 className="fell-sc text-[clamp(1.6rem,3.4vw,2.3rem)] text-accent-dark">The Map — Shelter</h2>
                  <p className="italic text-faint">women-and-children section kept separate in every camp ({plan.shelter.women_children_pct}%)</p>
                </div>
                <div className="mt-6 space-y-6">
                  {plan.shelter.camps.map((c: any) => (
                    <div key={c.name}>
                      <div className="flex flex-wrap justify-between gap-2 text-[1.05rem]">
                        <span className="fell">{c.name}</span>
                        <span><strong>{c.allocated}</strong><span className="text-faint"> / {c.capacity}</span></span>
                      </div>
                      <div className="hp-bar mt-2"><div style={{ width: `${(c.allocated / c.capacity) * 100}%` }} /></div>
                      <p className="mt-1.5 text-[0.93rem] italic text-faint">Women &amp; children section: {c.women_children_section} · source msg {c.source_msg}</p>
                    </div>
                  ))}
                </div>
              </section>


              {/* Food + Medical */}
              <section className="stack-card grid gap-x-12 gap-y-10 lg:grid-cols-2" data-slide style={{ top: "30px", ["--sx" as any]: "-44px" }}>
                <div>
                  <h2 className="fell-sc text-[clamp(1.6rem,3.4vw,2.3rem)] text-accent-dark">The Larder — Food</h2>
                  <p className="mt-3 text-[1.06rem] leading-relaxed">
                    {plan.food.kg_per_family_day} kg per family per day × {plan.food.families} families × {plan.food.days} days
                    = <strong>{Math.round(plan.food.total_kg).toLocaleString()} kg</strong>
                  </p>
                  <p className="mt-1.5 italic text-faint">Rate {rs(plan.food.rate)}/kg (msg {plan.food.rate_source_msg})</p>
                  <p className="mt-1.5 text-[1.06rem]">Cost <strong>{rs(plan.food.cost)}</strong>, charged to the food pool only</p>
                </div>
                <div>
                  <h2 className="fell-sc text-[clamp(1.6rem,3.4vw,2.3rem)] text-accent-dark">The Hospital Wing</h2>
                  <p className="mt-3 text-[1.06rem] leading-relaxed">Medicine packs: {plan.medical.people} people × {rs(plan.medical.pack_cost)} = <strong>{rs(plan.medical.cost)}</strong></p>
                  {plan.medical.staff.map((st: any, i: number) => (
                    <p key={i} className="mt-1.5 italic text-faint">{st.name || st.role}: at the camps until {st.until} daily (msg {st.source_msg})</p>
                  ))}
                  {plan.medical.cold_chain_items?.length > 0 && (
                    <p className="mt-1.5 italic text-faint">Cold chain ({plan.medical.cold_chain_items.join(", ")}): generator vehicle only</p>
                  )}
                </div>
              </section>


              {/* Transport */}
              <section className="stack-card" data-slide style={{ top: "40px", ["--sx" as any]: "44px" }}>
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <h2 className="fell-sc text-[clamp(1.6rem,3.4vw,2.3rem)] text-accent-dark">Journeys — Transport</h2>
                  <p className="italic text-faint">every load weighed against its vehicle</p>
                </div>
                <div className="mt-4 text-[1.05rem]">
                  {plan.transport.legs.map((l: any, i: number) => (
                    <div key={i} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-dashed border-line py-3">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="fell">{l.camp}</span>
                        <span className="text-muted">— {Math.round(l.kg).toLocaleString()} kg by {l.vehicle}, {l.trips} trip(s)</span>
                        {l.restricted && <span className="fell-sc rounded-sm bg-howler px-2 py-0.5 text-[12px] tracking-wide text-[#f7e9be]">road-restricted</span>}
                      </span>
                      <span className="shrink-0 font-bold">{rs(l.cost)}</span>
                    </div>
                  ))}
                  {plan.transport.medicine_trips.map((l: any, i: number) => (
                    <div key={"m" + i} className="flex flex-wrap justify-between gap-2 border-b border-dashed border-line py-3 text-muted">
                      <span>{l.camp} — medicines by {l.vehicle} (generator, cold box)</span>
                      <span className="shrink-0 font-semibold text-ink">{rs(l.cost)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between py-3 text-[1.05rem] font-bold">
                    <span>Transport total</span><span>{rs(plan.transport.cost)}</span>
                  </div>
                </div>
              </section>


              {/* Budget — the vaults */}
              <section className="stack-card" data-slide style={{ top: "50px", ["--sx" as any]: "-44px" }}>
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <h2 className="fell-sc text-[clamp(1.6rem,3.4vw,2.3rem)] text-accent-dark">Gringotts — The Vaults</h2>
                  <p className="italic text-faint">donor pools never mix; each cost is charged only to its own pool</p>
                </div>
                <div className="mt-7 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
                  {plan.budget.pools.map((p: any, i: number) => (
                    <div key={i} className="lg:border-l lg:border-line lg:pl-8 lg:first:border-0 lg:first:pl-0">
                      <h3 className="fell-sc text-[1.25rem] capitalize text-accent-dark">{p.areas.join(" / ")} pool</h3>
                      <p className="italic text-[0.9rem] text-faint">msg {p.source_msg} · {rs(p.amount)}</p>
                      <div className="hp-bar mt-3">
                        <div style={{ width: `${Math.max(0, Math.min(100, ((p.amount - p.remaining) / p.amount) * 100))}%` }} />
                      </div>
                      {p.charges.map((ch: any, j: number) => (
                        <div key={j} className="mt-2 flex justify-between text-[0.98rem] text-muted"><span>{ch.label}</span><span>− {rs(ch.amount)}</span></div>
                      ))}
                      <div className={`mt-2 flex justify-between text-[1.02rem] font-bold ${p.remaining < 0 ? "text-howler" : "text-accent-dark"}`}>
                        <span>Remaining</span><span>{rs(p.remaining)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>


              {/* Shifts + decisions */}
              <section className="stack-card grid gap-x-12 gap-y-10 lg:grid-cols-2" data-slide style={{ top: "60px", ["--sx" as any]: "44px" }}>
                <div>
                  <h2 className="fell-sc text-[clamp(1.6rem,3.4vw,2.3rem)] text-accent-dark">Prefect Rota — Shifts</h2>
                  {plan.shifts.volunteers ? (
                    <p className="mt-3 text-[1.05rem] leading-relaxed">
                      {plan.shifts.volunteers} volunteers · {plan.shifts.shifts_per_day} shifts a day of {plan.shifts.shift_hours}h · camps open {plan.shifts.open}–{plan.shifts.close} ·
                      needed {plan.shifts.needed_per_day} shifts/day, available {plan.shifts.available_per_day} →{" "}
                      <strong className={plan.shifts.feasible ? "text-[#3e6b4f]" : "text-howler"}>{plan.shifts.feasible ? "FEASIBLE" : "SHORTFALL"}</strong>
                    </p>
                  ) : <p className="mt-3 italic text-muted">No volunteer message yet.</p>}
                  {(plan.shifts.doctor || []).map((d: any, i: number) => (
                    <p key={i} className="mt-1.5 italic text-faint">Doctor cover: {d.name} until {d.until} daily (msg {d.source_msg}); after that, volunteer-only cover.</p>
                  ))}
                </div>
                <div>
                  <h2 className="fell-sc text-[clamp(1.6rem,3.4vw,2.3rem)] text-accent-dark">Decisions &amp; Reasons</h2>
                  <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[1.02rem] text-muted">
                    {plan.decisions.map((d: string, i: number) => <li key={i}>{d}</li>)}
                  </ol>
                </div>
              </section>

              {/* Howler — rejected claims, from the data */}
              {rejected.map((m) => (
                <section key={m.no} className="rise mt-[clamp(2rem,5vw,3.4rem)]" style={{ background: "linear-gradient(120deg,#5e130c,#8e2323 45%,#6e1810)" }}>
                  <div className="px-[clamp(1.1rem,3vw,2rem)] py-[clamp(1.4rem,3.5vw,2.2rem)] text-[#f7e9be]">
                    <h2 className="fell-sc text-[clamp(1.5rem,3.2vw,2.1rem)]">The Howler — A Message Refused</h2>
                    <p className="mt-2 max-w-[760px] text-[1.05rem] leading-relaxed">Message #{m.no} — {m.sender || "unknown sender"}</p>
                    {m.reason && <p className="mt-1.5 italic text-[#ebc9b0]">{m.reason}</p>}
                  </div>
                </section>
              ))}


              {/* Self-check */}
              <section className="stack-card" data-slide style={{ top: "70px", ["--sx" as any]: "-44px" }}>
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <h2 className="fell-sc text-[clamp(1.6rem,3.4vw,2.3rem)] text-accent-dark">The Sorting of Checks</h2>
                  <p className="italic text-faint">the plan re-verified by code after every run and update</p>
                </div>
                <div className="mt-6 grid gap-x-12 gap-y-3 md:grid-cols-2">
                  {(plan.checks || []).map((ch: any, i: number) => (
                    <div key={i} className="flex items-start gap-3 text-[1.02rem]">
                      <span className={`fell-sc mt-0.5 shrink-0 rounded-sm px-2 py-0.5 text-[12.5px] tracking-wider ${ch.ok ? "bg-[#3e6b4f] text-[#f2e7c6]" : "bg-howler text-[#f7e9be]"}`}>{ch.ok ? "PASS" : "FAIL"}</span>
                      <span><strong className="fell font-normal">{ch.label}</strong> <span className="text-muted">— {ch.detail}</span></span>
                    </div>
                  ))}
                </div>
                {(plan.unapplied || []).length > 0 && (
                  <div className="mt-7">
                    <h3 className="fell-sc text-[1.2rem] text-accent-dark">Extracted but not applied — coordinator review</h3>
                    {plan.unapplied.map((u: any, i: number) => (
                      <p key={i} className="mt-1.5 italic text-muted">(msg {u.msg}) {u.summary}</p>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {tab === "run" && (
            <section className="stack-card" data-slide style={{ top: "10px", ["--sx" as any]: "-44px" }}>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <h2 className="fell-sc text-[clamp(1.6rem,3.4vw,2.3rem)] text-accent-dark">Run a New Assessment</h2>
                <p className="italic text-faint">the same engine, from this page</p>
              </div>
              <p className="mt-3 max-w-[68ch] leading-relaxed">
                Paste a pack of messages below, or upload the .txt file. The engine runs on the server — no key, no setup. The model reads each message;
                plain code does the planning — exactly as the command-line run does. Afterwards, paste a
                single new message and send it as an update: the plan re-plans around it.
              </p>
              <div className="mt-6 grid gap-5">
                <div>
                  <label className="fell-sc text-[1.05rem] text-accent-dark" htmlFor="pack-text">Messages</label>
                  <textarea id="pack-text" rows={10} value={draft} onChange={(e) => setDraft(e.target.value)}
                    placeholder={"Paste messages here — one message per block, a blank line between messages.\n\nFor an update, paste just the new message (1–3 blocks)."}
                    className="mt-1.5 w-full rounded border border-line bg-[#fffaf0]/70 px-3 py-2.5 leading-relaxed text-ink outline-none focus:border-accent" />
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <label className="rounded-full border border-accent px-4 py-2 text-[0.95rem] font-bold text-accent-dark transition hover:bg-[#c9a227]/15">
                      Upload a .txt pack
                      <input type="file" accept=".txt,text/plain" className="hidden"
                        onChange={(e) => { const f = e.target.files?.[0]; if (f) f.text().then(setDraft); }} />
                    </label>
                    <span className="text-[0.88rem] italic text-faint">the file fills the box above — nothing is uploaded anywhere</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button onClick={() => runLive(false)} disabled={!!busy}
                    className="magnetic rounded-full bg-[#8c6d1f] px-6 py-3 font-bold text-[#fff7dd] shadow hover:bg-[#6d5516] disabled:opacity-50">
                    Run new assessment
                  </button>
                  <button onClick={() => runLive(true)} disabled={!!busy}
                    className="magnetic rounded-full border border-accent px-6 py-3 font-bold text-accent-dark hover:bg-[#c9a227]/15 disabled:opacity-50">
                    Send as update
                  </button>
                  {busy && <span className="italic text-faint">{busy}</span>}
                </div>
                {hasStore && !busy && <p className="text-[0.92rem] italic text-faint">A run is saved in this browser — updates will build on it.</p>}
                {runErr && <p className="rounded border border-howler/50 bg-howler/10 px-3 py-2 font-bold text-howler">{runErr}</p>}
              </div>
            </section>
          )}

          {tab === "trace" && (
            <section className="hp-panel rise p-4 md:p-5">
              <pre className="max-h-[72vh] overflow-auto whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink">{trace || "No trace yet."}</pre>
            </section>
          )}

          {tab === "messages" && (
            <section className="rise">
              {messages.map((m, i) => (
                <article key={m.no} className={`py-5 ${i < messages.length - 1 ? "border-b border-dashed border-line" : ""}`}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="fell-sc text-[1.1rem] text-accent-dark">#{m.no}</span>
                    <span className="fell text-[1.05rem]">{m.sender || "Unknown sender"}</span>
                    <span className="text-[0.9rem] italic text-faint">{m.date || ""}</span>
                    <span className={`fell-sc ml-auto rounded-sm px-2.5 py-1 text-[12px] uppercase tracking-wider ${STATUS_STYLE[m.status] || "bg-[#6b6257] text-[#f2e7c6]"}`}>{m.status}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap leading-relaxed text-muted">{m.text}</p>
                  {m.reason && <p className="mt-2 border-l-2 border-gold pl-3 text-[0.95rem] italic text-ink">{m.reason}</p>}
                </article>
              ))}
            </section>
          )}
        </div>

        <footer className="night-bg px-5 py-10 text-center">
          <div className="mx-auto h-px w-40 bg-gradient-to-r from-transparent via-[#c9a227] to-transparent" />
          <p className="fell-sc mt-6 text-[19px] tracking-wide text-goldbright">Flood Relief Planner</p>
          <p className="mt-1.5 italic text-[#b3a37e]">The model only reads. Plain code plans.</p>
          <nav className="mt-5 flex flex-wrap justify-center gap-2">
            {NAV.map((n) => (
              <button key={n.id} onClick={() => { setTab(n.id); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                className="magnetic rounded-full border border-[#c9a227]/40 px-4 py-2 text-[13.5px] tracking-wide text-[#efe3c0] transition hover:border-[#c9a227] hover:text-goldbright">
                {n.label}
              </button>
            ))}
          </nav>
          <p className="mt-6 text-[14.5px] leading-relaxed text-[#cfc09a]">
            Team AXIONS — Abdul Wahid (Team Lead) · Abdul Moiz
          </p>
          <p className="mt-1 text-[13.5px] italic text-[#8e8163]">
            HackSphere &rsquo;26 · GDG On Campus · COMSATS University Islamabad, Attock Campus
          </p>
          <p className="mt-4 text-[13.5px] tracking-wide text-[#8e8163]">
            One command · One page · Every figure traced to its message ·{" "}
            <a href="https://github.com/abduIwahid/combits-hackathon-2026" target="_blank" rel="noreferrer" className="text-goldbright underline decoration-[#c9a227]/50 underline-offset-4 hover:decoration-[#c9a227]">
              GitHub
            </a>
          </p>
        </footer>
      </div>
    </main>
  );
}
