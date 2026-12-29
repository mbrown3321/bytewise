"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/button";
import {
  setCodeLanguage,
  useCodeLanguage,
} from "@/components/code-tabs/code-language";
import {
  CODE_LANGUAGE_LABELS,
  CODE_LANGUAGES,
  type CodeLanguage,
} from "@/lib/content/code-languages";
import { fetchLatestCode } from "@/lib/exercise/client";
import { loadDrafts } from "@/lib/exercise/drafts";
import { ExercisePanel } from "./exercise-panel";
import { useLessonId } from "@/components/lesson-id";
import type { ExerciseCode, ExercisePassedDetail } from "./use-exercise";

type ExerciseClientProps = {
  id: string;
  code: Record<CodeLanguage, ExerciseCode>;
  hints: ReactNode[];
  /** The prompt. */
  children?: ReactNode;
  /** Called, besides the window event, when every test passes. */
  onAllPassed?: (detail: ExercisePassedDetail) => void;
};

type CodeByLanguage = Partial<Record<CodeLanguage, string>>;

/**
 * The reader's code per language: drafts from this tab, and a signed-in
 * reader's latest saved code. Loaded again when they navigate back to the page.
 */
function useReaderCode(id: string) {
  const lessonId = useLessonId();
  const [drafts, setDrafts] = useState<CodeByLanguage>({});
  const [saved, setSaved] = useState<CodeByLanguage>({});
  useEffect(() => {
    if (!lessonId) return;
    let current = true;
    async function load(lessonId: string) {
      // Drafts are quick to read. Showing them first keeps the reader from
      // typing over one while the saved code loads.
      const drafts = await loadDrafts(lessonId, id);
      if (!current) return;
      setDrafts(drafts);
      const latest = await fetchLatestCode(lessonId, id);
      if (current) setSaved(latest);
    }
    load(lessonId).catch((error: unknown) =>
      console.error("Couldn't load saved code:", error),
    );
    return () => {
      current = false;
    };
  }, [lessonId, id]);
  return { drafts, saved };
}

/**
 * An exercise: the prompt, a language picker, the hints, and an
 * ExercisePanel for the reader's language.
 */
export function ExerciseClient({
  id,
  code,
  hints,
  children,
  onAllPassed,
}: ExerciseClientProps) {
  const language = useCodeLanguage();
  const { drafts, saved } = useReaderCode(id);
  // Languages with a Run or Check under way. A panel keeps running while
  // hidden, so only the shown one's disables the picker.
  const [busy, setBusy] = useState<Partial<Record<CodeLanguage, boolean>>>({});
  const [hintsShown, setHintsShown] = useState(0);
  // Panels mount the first time their language is shown, then stay mounted
  // (hidden) so switching back keeps the draft and a Check keeps running.
  const [shown, setShown] = useState<ReadonlySet<CodeLanguage>>(
    () => new Set([language]),
  );
  if (!shown.has(language)) setShown(new Set([...shown, language]));

  const hintList = (
    <>
      {hintsShown < hints.length && (
        <Button
          variant="quiet"
          onClick={() => setHintsShown((n) => n + 1)}
          className="not-prose my-2"
        >
          {hintsShown === 0 ? "Show a hint" : "Show another hint"} (
          {hintsShown + 1} of {hints.length})
        </Button>
      )}
      {hintsShown > 0 && (
        <ol aria-label="Hints" className="my-2 list-decimal pl-6">
          {hints.slice(0, hintsShown).map((hint, index) => (
            <li key={index}>{hint}</li>
          ))}
        </ol>
      )}
    </>
  );

  return (
    <section
      aria-label={`Exercise ${id}`}
      className="my-8 rounded-lg border border-border p-4"
    >
      <h2 className="not-prose mb-2 text-sm font-semibold tracking-wide text-muted uppercase">
        Exercise
      </h2>
      {children}
      <div
        role="group"
        aria-label="Exercise language"
        className="not-prose mb-2 flex gap-1"
      >
        {CODE_LANGUAGES.map((lang) => (
          <button
            key={lang}
            type="button"
            aria-pressed={lang === language}
            disabled={busy[language]}
            onClick={() => setCodeLanguage(lang)}
            className="rounded-md px-3 py-1 text-sm font-medium text-muted transition-colors hover:text-foreground aria-pressed:bg-accent-soft aria-pressed:text-accent"
          >
            {CODE_LANGUAGE_LABELS[lang]}
          </button>
        ))}
      </div>
      {CODE_LANGUAGES.filter((lang) => shown.has(lang)).map((lang) => (
        <div key={lang} hidden={lang !== language}>
          <ExercisePanel
            id={id}
            language={lang}
            code={code[lang]}
            draft={drafts[lang]}
            saved={saved[lang]}
            onBusyChange={(isBusy) =>
              setBusy((previous) => ({ ...previous, [lang]: isBusy }))
            }
            onAllPassed={onAllPassed}
          >
            {/* The hints show in whichever panel is shown. */}
            {lang === language && hintList}
          </ExercisePanel>
        </div>
      ))}
    </section>
  );
}
