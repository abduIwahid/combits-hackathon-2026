"use client";

import { useEffect, useRef } from "react";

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

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="mt-[clamp(2.2rem,5vw,3.6rem)] first:mt-0">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="fell-sc text-[clamp(1.6rem,3.4vw,2.3rem)] text-accent-dark">{title}</h2>
        {sub && <p className="italic text-faint">{sub}</p>}
      </div>
      <div className="mt-4 max-w-[72ch] space-y-4 leading-relaxed">{children}</div>
    </section>
  );
}

export default function AboutPage() {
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
          <div className="flex flex-wrap gap-x-2 gap-y-1">
            <a href="/" className="fell-sc rounded-sm px-4 py-2 text-[15.5px] tracking-wide text-[#efe3c0] transition hover:text-goldbright">← The Plan</a>
            <a href="/run" className="fell-sc rounded-sm px-4 py-2 text-[15.5px] tracking-wide text-[#efe3c0] transition hover:text-goldbright">Run It Live</a>
          </div>
        </nav>
        <div className="relative z-10 mx-auto max-w-[1180px] px-[clamp(1rem,4vw,2.5rem)] pb-10 pt-4 text-center md:pb-14">
          <p className="fell-sc text-[13px] uppercase tracking-[0.3em] text-[#b9a87f]">Team AXIONS</p>
          <h1 className="fell mt-3 text-[clamp(2.4rem,6vw,4.2rem)] leading-[1.05] text-[#f5ecd2]">
            About <span className="goldline">Us</span>
          </h1>
          <p className="mx-auto mt-4 max-w-[62ch] text-[clamp(1rem,1.6vw,1.13rem)] italic leading-relaxed text-[#d9cba3]">
            Two students, one rule: the model only reads — every decision a machine makes here can be traced, checked and explained.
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
          <Section title="The Problem" sub="why this exists">
            <p>
              When floods displace a village, relief is not planned in a system — it is planned inside a pile of emails,
              WhatsApp forwards and paper notices, in English and Roman Urdu, arriving out of order. Counts conflict,
              prices go stale, donor funds sit in separate pools that must never mix, and one wrong instruction can
              wreck the whole operation. Done by hand, the plan is slow, error-prone and impossible to audit afterwards.
            </p>
          </Section>

          <div className="hairline my-[clamp(2rem,5vw,3.4rem)]" />

          <Section title="Our Approach" sub="language to the model, judgement to the code">
            <p><strong>The model only reads.</strong> A small language model reads each message once and extracts facts, rules and claims as structured JSON. It never calculates, never decides.</p>
            <p><strong>Plain code plans.</strong> Arithmetic, conflict resolution, fund separation and validation are deterministic code — the same input always gives the same plan, and every figure cites the message it came from.</p>
            <p><strong>Claims are checked.</strong> An instruction a sender makes — a truck load, a fund transfer, a longer shift, a route — is validated against the rules before it can touch the plan. Impossible orders are refused, with the reason printed.</p>
            <p><strong>Nothing is hidden.</strong> Every model call is printed in the trace with its token count, and an eight-point self-check runs after every solve.</p>
          </Section>

          <div className="hairline my-[clamp(2rem,5vw,3.4rem)]" />

          <Section title="The Team" sub="AXIONS">
            <p><strong>Abdul Wahid — Team Lead.</strong> The reading engine, the planning and validation code, and this website.</p>
            <p><strong>Abdul Moiz — Team Member.</strong> Team AXIONS, HackSphere &rsquo;26.</p>
            <p className="italic text-faint">Built for HackSphere &rsquo;26, organised by GDG On Campus at COMSATS University Islamabad, Attock Campus.</p>
          </Section>
        </div>

        <footer className="night-bg px-5 py-9 text-center">
          <p className="fell-sc text-[17px] tracking-wide text-goldbright">Flood Relief Planner</p>
          <p className="mt-1.5 italic text-[#8e8163]">HackSphere &rsquo;26 · Round 01 · Team AXIONS · the model reads, the code decides.</p>
        </footer>
      </div>
    </main>
  );
}
