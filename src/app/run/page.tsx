"use client";

import { useEffect, useRef, useState } from "react";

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

function rs(n: number) {
  return "Rs " + Math.round(n).toLocaleString("en-US");
}

export default function RunPage() {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState("");
  const [runErr, setRunErr] = useState("");
  const [hasStore, setHasStore] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [chat, setChat] = useState<Array<{ who: "you" | "agent"; text: string }>>([]);
  const [chatText, setChatText] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const plan = result?.plan;
  const areaCosts: Array<[string, number]> = (() => {
    const m = new Map<string, number>();
    (plan?.budget.pools || []).forEach((p: any) => (p.charges || []).forEach((c: any) => m.set(c.label, (m.get(c.label) || 0) + c.amount)));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  })();
  const maxArea = areaCosts[0]?.[1] || 1;
  const kgPerDay = plan ? plan.food.total_kg / plan.food.days : 0;

  useEffect(() => {
    try { setHasStore(!!localStorage.getItem("relief_store")); } catch {}
  }, []);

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
      try {
        localStorage.setItem("relief_store", JSON.stringify(j.store));
        localStorage.setItem("relief_result", JSON.stringify({ data: j.data, trace: j.trace }));
      } catch {}
      setResult(j.data);
      setHasStore(true);
      setBusy("");
      setDraft("");
    } catch (e: any) {
      setBusy("");
      setRunErr(e?.message || "Something went wrong.");
    }
  }

  async function sendChat() {
    const textMsg = chatText.trim();
    if (!textMsg || chatBusy) return;
    let store: any = null;
    try { store = JSON.parse(localStorage.getItem("relief_store") || "null"); } catch {}
    if (!store) { setChat((c) => [...c, { who: "agent", text: "Run an assessment first — then I will remember it and take your updates here." }]); return; }
    const prev = result?.plan?.summary;
    setChat((c) => [...c, { who: "you", text: textMsg }]);
    setChatText("");
    setChatBusy(true);
    try {
      const r = await fetch("/api/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "ingest", store, message: textMsg }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Reading failed.");
      const r2 = await fetch("/api/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "solve", store: j.store }) });
      const j2 = await r2.json();
      if (!r2.ok) throw new Error(j2.error || "Planning failed.");
      try {
        localStorage.setItem("relief_store", JSON.stringify(j2.store));
        localStorage.setItem("relief_result", JSON.stringify({ data: j2.data, trace: j2.trace }));
      } catch {}
      setResult(j2.data);
      const msgs = j2.data.messages || [];
      const last: any = msgs[msgs.length - 1] || {};
      const now = j2.data.plan.summary;
      let reply = "";
      if (last.status === "rejected") reply = `Refused. ${last.reason || "It breaks a rule in the pack."}`;
      else if (last.status === "irrelevant") reply = "Noted — but it carries no planning facts, so the plan is unchanged.";
      else if (last.status === "error") reply = "That message could not be read. The plan is unchanged and still valid.";
      else {
        const bits: string[] = [];
        if (prev) {
          if (prev.total_cost !== now.total_cost) bits.push(`total cost ${rs(prev.total_cost)} → ${rs(now.total_cost)}`);
          if (prev.total_kg !== now.total_kg) bits.push(`ration ${prev.total_kg.toLocaleString()} kg → ${now.total_kg.toLocaleString()} kg`);
          if (prev.families !== now.families) bits.push(`families ${prev.families} → ${now.families}`);
        }
        reply = bits.length ? `Applied — ${bits.join(" · ")}. The dashboard above is updated.` : "Applied. The plan totals are unchanged, and the dashboard above reflects it.";
        if (last.status === "stale") reply = "Recorded — its facts were superseded by a later message, so the plan stands.";
      }
      setChat((c) => [...c, { who: "agent", text: reply }]);
    } catch (e: any) {
      setChat((c) => [...c, { who: "agent", text: e?.message || "Something went wrong — the plan is unchanged." }]);
    }
    setChatBusy(false);
  }

  return (
    <main className="min-h-screen">
      <Snitch />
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
          <a href="/" className="fell-sc rounded-sm px-4 py-2 text-[15.5px] tracking-wide text-[#efe3c0] transition hover:text-goldbright">← Back to the Plan</a>
        </nav>
        <div className="relative z-10 mx-auto max-w-[1180px] px-[clamp(1rem,4vw,2.5rem)] pb-10 pt-4 text-center md:pb-14">
          <p className="fell-sc text-[13px] uppercase tracking-[0.3em] text-[#b9a87f]">Your pack, planned live</p>
          <h1 className="fell mt-3 text-[clamp(2.4rem,6vw,4.2rem)] leading-[1.05] text-[#f5ecd2]">
            Run a New <span className="goldline">Assessment</span>
          </h1>
          <p className="mx-auto mt-4 max-w-[62ch] text-[clamp(1rem,1.6vw,1.13rem)] italic leading-relaxed text-[#d9cba3]">
            No demo data. Paste or upload any real pack of messages and the engine plans it here — then send update messages and watch the plan change.
          </p>
        </div>
      </header>

      <div className="marquee" aria-hidden="true">
        <div className="track">
          {[0, 1].map((n) => (
            <span key={n}>The model only reads <i>✦</i> Plain code plans <i>✦</i> Every figure traced to its message <i>✦</i> Funds never mix <i>✦</i> Claims checked, refusals explained <i>✦</i> Shortfalls reported, never hidden <i>✦</i></span>
          ))}
        </div>
      </div>

      <div className="parchment-bg">
        <div className="mx-auto max-w-[1180px] px-[clamp(1rem,4vw,2.5rem)] py-[clamp(2rem,5vw,3.4rem)]">
          <section className="hp-panel p-[clamp(18px,3vw,30px)]">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h2 className="fell-sc text-[clamp(1.6rem,3.4vw,2.3rem)] text-accent-dark">The Assessment</h2>
              <p className="italic text-faint">the same engine, from this page</p>
            </div>
            <p className="mt-3 max-w-[68ch] leading-relaxed">
              Paste a pack of messages below, or upload the .txt file. The engine runs on the server — no key, no setup.
              The model reads each message; plain code does the planning — exactly as the command-line run does.
              Afterwards, paste a single new message and send it as an update: the plan re-plans around it.
            </p>
            <div className="mt-6 grid gap-5">
              <div>
                <label className="fell-sc text-[1.05rem] text-accent-dark" htmlFor="pack-text">Messages</label>
                <textarea id="pack-text" rows={12} value={draft} onChange={(e) => setDraft(e.target.value)}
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

          {plan && (
            <>
              <div className="mt-10 flex flex-wrap gap-x-10 gap-y-3">
                {[
                  [plan.summary.families.toLocaleString(), "families"],
                  [plan.summary.people.toLocaleString(), "people"],
                  [`${plan.summary.days} days`, "of operation"],
                  [`${plan.summary.total_kg.toLocaleString()} kg`, "of ration"],
                  [rs(plan.summary.total_cost), "total plan cost"],
                  [`${plan.checks.filter((c: any) => c.ok).length}/${plan.checks.length}`, "self-checks pass"],
                ].map(([v, l]) => (
                  <div key={l as string}>
                    <div className="fell-sc text-[clamp(1.4rem,2.6vw,1.9rem)] text-accent-dark">{v}</div>
                    <div className="text-[0.9rem] italic text-faint">{l}</div>
                  </div>
                ))}
              </div>

              <section className="hp-panel mt-8 p-[clamp(18px,3vw,30px)]">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <h2 className="fell-sc text-[clamp(1.6rem,3.4vw,2.3rem)] text-accent-dark">The Dashboard</h2>
                  <p className="italic text-faint">your run, drawn — send another message above to update it</p>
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
                <p className="mt-7 text-[0.95rem] italic text-faint">
                  The full plan, the trace and every message are on the{" "}
                  <a href="/" className="font-bold text-accent-dark underline decoration-[#c9a227]/60 underline-offset-4">home page</a>
                  {" "}— it now shows this run.
                </p>
              </section>
            </>
          )}

          {(plan || hasStore) && (
            <section className="hp-panel mt-10 p-[clamp(18px,3vw,30px)]">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <h2 className="fell-sc text-[clamp(1.6rem,3.4vw,2.3rem)] text-accent-dark">Talk to the Agent</h2>
                <p className="italic text-faint">it remembers this assessment — just say the update</p>
              </div>
              <div className="mt-5 max-h-[320px] space-y-3 overflow-auto pr-1">
                {chat.length === 0 && (
                  <p className="italic text-faint">Try: “Ration rate is now Rs 350 per kg.” — or paste any new message, even a wrong one, and watch it being checked.</p>
                )}
                {chat.map((m, i) => (
                  <div key={i} className={m.who === "you" ? "flex justify-end" : "flex justify-start"}>
                    <p className={m.who === "you"
                      ? "max-w-[80%] rounded-2xl rounded-br-sm bg-[#8c6d1f] px-4 py-2.5 leading-relaxed text-[#fff7dd]"
                      : "max-w-[80%] rounded-2xl rounded-bl-sm border border-line bg-[#fffaf0]/80 px-4 py-2.5 leading-relaxed text-ink"}>
                      {m.text}
                    </p>
                  </div>
                ))}
                {chatBusy && <p className="italic text-faint">The agent is reading…</p>}
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <input value={chatText} onChange={(e) => setChatText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") sendChat(); }}
                  placeholder="Say the update in plain words…"
                  className="min-w-[220px] flex-1 rounded-full border border-line bg-[#fffaf0]/70 px-5 py-3 text-ink outline-none focus:border-accent" />
                <button onClick={sendChat} disabled={chatBusy}
                  className="magnetic rounded-full bg-[#8c6d1f] px-6 py-3 font-bold text-[#fff7dd] shadow hover:bg-[#6d5516] disabled:opacity-50">
                  Send
                </button>
              </div>
            </section>
          )}
        </div>

        <footer className="night-bg px-5 py-9 text-center">
          <p className="fell-sc text-[17px] tracking-wide text-goldbright">Flood Relief Planner</p>
          <p className="mt-1.5 italic text-[#8e8163]">HackSphere &rsquo;26 · Round 01 · Team AXIONS · the model reads, the code decides.</p>
        </footer>
      </div>
    </main>
  );
}
