const pillars = [
  {
    id: "problem",
    title: "The Problem",
    body: "The problem statement for this build is announced at the event. This section gets replaced the moment it lands.",
  },
  {
    id: "solution",
    title: "The Solution",
    body: "A focused web app built during the hackathon: one core flow, done properly, demo-ready from the first hour.",
  },
  {
    id: "impact",
    title: "The Impact",
    body: "Who this helps and why it matters, written for the judges once the problem and the users are known.",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5">
          <span className="text-lg font-extrabold tracking-tight text-ink">
            COMBITS<span className="text-accent"> &rsquo;26</span>
          </span>
          <nav className="hidden items-center gap-8 text-sm font-medium text-muted sm:flex">
            <a href="#problem" className="transition hover:text-ink">Problem</a>
            <a href="#solution" className="transition hover:text-ink">Solution</a>
            <a href="#impact" className="transition hover:text-ink">Impact</a>
          </nav>
          <a
            href="#solution"
            className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-accent-dark"
          >
            View the build
          </a>
        </div>
      </header>

      <main className="flex-1">
        <section className="bg-soft">
          <div className="mx-auto w-full max-w-6xl px-5 py-20 text-center sm:py-24">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">
              COMBITS 2026 &middot; Hackathon Build
            </p>
            <h1 className="mx-auto mt-4 max-w-3xl text-4xl font-extrabold leading-tight tracking-tight text-ink sm:text-5xl">
              Built live, against the clock, on one real problem.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
              This is the working home of our COMBITS 2026 hackathon project.
              The scaffold is ready; the problem statement, features and demo
              flow land here as the build progresses.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <a
                href="#problem"
                className="rounded-full bg-accent px-6 py-3 text-sm font-semibold text-white transition hover:bg-accent-dark"
              >
                See the problem
              </a>
              <a
                href="#impact"
                className="rounded-full border border-line bg-white px-6 py-3 text-sm font-semibold text-ink transition hover:border-accent hover:text-accent"
              >
                Why it matters
              </a>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-5 py-16">
          <div className="grid gap-5 md:grid-cols-3">
            {pillars.map((p) => (
              <article
                key={p.id}
                id={p.id}
                className="rounded-2xl border border-line bg-white p-6 shadow-[0_1px_3px_rgba(15,31,56,0.06)]"
              >
                <h2 className="text-lg font-bold text-ink">{p.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">{p.body}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 px-5 py-6 text-sm text-muted sm:flex-row">
          <span>COMBITS 2026 &middot; COMSATS University Islamabad, Attock Campus</span>
          <span>Built with Next.js and Tailwind CSS</span>
        </div>
      </footer>
    </div>
  );
}
