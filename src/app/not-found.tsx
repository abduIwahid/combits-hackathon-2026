import Link from "next/link";

export default function NotFound() {
  return (
    <main className="night-bg relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-5 py-14 text-center">
      <p className="fell text-[clamp(0.82rem,1.5vw,0.95rem)] italic tracking-[0.16em] text-[#d8c48d]">
        ERROR 404 · OR PERHAPS AN INVISIBILITY CLOAK
      </p>
      <div className="fell-sc mt-3 flex items-center justify-center gap-[0.04em] leading-none text-[#efe3c0]"
        style={{ fontSize: "clamp(6rem,22vw,12rem)", textShadow: "0 6px 0 rgba(0,0,0,.35), 0 0 60px rgba(233,199,102,.22)" }}>
        <span>4</span>
        <svg viewBox="0 0 64 64" style={{ width: "0.82em", height: "0.82em" }} aria-hidden="true">
          <path d="M18 26 C4 16 2 6 6 2 C14 4 22 14 22 24" fill="#f5edd6" stroke="#c9a227" />
          <path d="M46 26 C60 16 62 6 58 2 C50 4 42 14 42 24" fill="#f5edd6" stroke="#c9a227" />
          <circle cx="32" cy="34" r="15" fill="#e9c766" stroke="#8c6d1f" strokeWidth="2" />
          <path d="M20 30 a15 15 0 0 1 24 0" fill="none" stroke="#8c6d1f" strokeWidth="1.6" />
        </svg>
        <span>4</span>
      </div>
      <h1 className="fell-sc mt-2 text-[clamp(1.9rem,4.6vw,3rem)] text-[#efe3c0]">This Page Has Vanished</h1>
      <p className="mt-4 max-w-[600px] text-[clamp(1rem,1.6vw,1.15rem)] italic leading-relaxed text-[#cbbd93]">
        The Marauder&rsquo;s Map has been consulted. It shows every corridor, every classroom, every soul
        in the castle — and <i>nothing</i> where this page should be. It may be hiding in the Room of
        Requirement, which appears only when a page is truly needed.
      </p>
      <div className="mt-9 flex flex-wrap justify-center gap-4">
        <Link href="/"
          className="fell-sc rounded-sm border border-[#8c6d1f] bg-gradient-to-b from-[#e9c766] to-[#c9a227] px-7 py-3 text-[1.05rem] tracking-wide text-[#241a05] shadow-[0_6px_22px_rgba(201,162,39,.35)] transition hover:-translate-y-0.5">
          Return to the Great Hall
        </Link>
        <Link href="/"
          className="fell-sc rounded-sm border border-[rgba(239,227,192,.55)] px-7 py-3 text-[1.05rem] tracking-wide text-[#efe3c0] transition hover:-translate-y-0.5 hover:text-[#e9c766]">
          Consult the Map — the Plan
        </Link>
      </div>
      <p className="fell mt-9 text-[0.95rem] italic text-[#7e6fa3]">Mischief managed.</p>
    </main>
  );
}
