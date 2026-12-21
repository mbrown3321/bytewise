import Link from "next/link";
import { getTracks } from "@/lib/content/loader";
import { trackHref } from "@/lib/content/urls";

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
            Choose your track
          </h2>
          <p className="mt-2 text-muted">
            Pick the starting point that fits where you are.
          </p>
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {getTracks().map((track) => (
              <article
                key={track.slug}
                className="relative flex flex-col rounded-xl border border-border bg-background p-6 transition-colors hover:border-accent"
              >
                <p className="text-sm font-medium text-accent">
                  {track.audience}
                </p>
                <h3 className="mt-1 text-xl font-semibold">
                  {/* The ::after covers the card, so all of it is clickable
                      while the link's name stays just the title. */}
                  <Link
                    href={trackHref(track)}
                    className="after:absolute after:inset-0 hover:text-accent"
                  >
                    {track.title}
                  </Link>
                </h3>
                <p className="mt-3 text-muted">{track.description}</p>
                {track.modules.length > 0 && (
                  <ul
                    className="mt-5 flex flex-wrap gap-2"
                    aria-label="Modules"
                  >
                    {track.modules.map((mod) => (
                      <li
                        key={mod.slug}
                        className="rounded-md bg-accent-soft px-2.5 py-1 text-sm"
                      >
                        {mod.title}
                      </li>
                    ))}
                  </ul>
                )}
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
