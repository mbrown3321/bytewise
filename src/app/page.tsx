// Track summaries are hard-coded until the track outlines (MAT-100, MAT-101)
// fill in content/curriculum.json; then read them with getTracks().
const tracks = [
  {
    slug: "foundations",
    title: "Foundations",
    audience: "For complete beginners",
    description:
      "Start from zero. Learn what a program is and how to write one, then build up one concept at a time.",
    topics: [
      "What a program is",
      "Values and variables",
      "Control flow",
      "Functions",
      "Collections",
      "Debugging",
    ],
  },
  {
    slug: "cs-for-working-devs",
    title: "CS for Working Devs",
    audience: "For self-taught developers",
    description:
      "Already shipping code? Fill in the computer science that bootcamps and tutorials skip.",
    topics: [
      "Big-O",
      "Arrays and linked lists",
      "Hash maps",
      "Trees and graphs",
      "Recursion",
      "Memory: stack vs. heap",
      "Git internals",
      "Testing",
    ],
  },
];

const steps = [
  {
    title: "Read a short lesson",
    body: "Each lesson covers one idea in about ten minutes, with examples you can run.",
  },
  {
    title: "Write real code",
    body: "Exercises run JavaScript and Python right in your browser. No setup, no installs.",
  },
  {
    title: "Keep your streak",
    body: "Sign in to save progress, build a daily streak, and earn badges as you go.",
  },
];

export default function Home() {
  return (
    <>
      <section className="container-page pt-16 pb-14 sm:pt-24">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs text-muted">
          <span aria-hidden className="size-1.5 rounded-full bg-accent" />
          Under construction: lessons are on the way
        </p>
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          Learn how software really works, one byte at a time.
        </h1>
        <p className="mt-5 max-w-xl text-lg text-pretty text-muted">
          Bytewise teaches computer science and software development
          fundamentals through short lessons and hands-on exercises that run in
          your browser.
        </p>
        <a
          href="#tracks"
          className="mt-8 inline-flex h-11 items-center rounded-lg bg-accent px-5 font-medium text-accent-foreground transition-opacity hover:opacity-90"
        >
          Explore the tracks
        </a>
      </section>

      <section
        id="tracks"
        aria-labelledby="tracks-heading"
        className="scroll-mt-4 border-t border-border bg-surface"
      >
        <div className="container-page py-14">
          <h2
            id="tracks-heading"
            className="text-2xl font-semibold tracking-tight"
          >
            Two tracks, one goal
          </h2>
          <p className="mt-2 text-muted">
            Pick the starting point that fits where you are.
          </p>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {tracks.map((track) => (
              <article
                key={track.slug}
                className="flex flex-col rounded-xl border border-border bg-background p-6"
              >
                <p className="text-sm font-medium text-accent">
                  {track.audience}
                </p>
                <h3 className="mt-1 text-xl font-semibold">{track.title}</h3>
                <p className="mt-3 text-muted">{track.description}</p>
                <ul className="mt-5 flex flex-wrap gap-2" aria-label="Topics">
                  {track.topics.map((topic) => (
                    <li
                      key={topic}
                      className="rounded-md bg-accent-soft px-2.5 py-1 text-sm"
                    >
                      {topic}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="how-heading" className="container-page py-14">
        <h2 id="how-heading" className="text-2xl font-semibold tracking-tight">
          How it works
        </h2>
        <ol className="mt-8 grid gap-6 sm:grid-cols-3">
          {steps.map((step, i) => (
            <li key={step.title}>
              <span className="font-mono text-sm text-accent">0{i + 1}</span>
              <h3 className="mt-1 font-semibold">{step.title}</h3>
              <p className="mt-2 text-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
