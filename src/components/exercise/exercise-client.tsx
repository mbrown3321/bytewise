"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  CodeEditor,
  ConsolePanel,
  InputPrompt,
} from "@/components/code-editor";
import { useCodeRun } from "@/components/code-editor/use-code-run";
import {
  setCodeLanguage,
  useCodeLanguage,
} from "@/components/code-tabs/code-language";
import {
  CODE_LANGUAGE_LABELS,
  CODE_LANGUAGES,
  type CodeLanguage,
} from "@/lib/content/code-languages";
import {
  buildTestProgram,
  parseResultLine,
  type TestCase,
  type TestResult,
} from "@/lib/exercise/harness";
import { recordExerciseAttempt } from "@/lib/exercise/actions";
import { fetchLatestCode } from "@/lib/exercise/client";
import { hasSession } from "@/lib/profile/client";
import { compiles } from "@/lib/runner/execute";
import { CANCELLED } from "@/lib/runner/protocol";
import type { RunResult } from "@/lib/runner/types";
import { CHECK_VERSION_EVENT } from "@/lib/version";
import { useExerciseLesson } from "./exercise-lesson";

export type ExerciseCode = {
  starter: string;
  tests: TestCase[];
  /** testsHash(tests), computed on the server. */
  testsHash: string;
};

export type ExercisePassedDetail = { id: string; language: CodeLanguage };

/**
 * Dispatched on `window` when every test of an exercise passes, with an
 * ExercisePassedDetail.
 */
export const EXERCISE_PASSED_EVENT = "bytewise:exercise-passed";

/** Wall-clock limit for one Run or Check, not counting Python's first download. */
export const EXERCISE_TIMEOUT_MS = 5000;

type ExerciseClientProps = {
  id: string;
  code: Record<CodeLanguage, ExerciseCode>;
  hints: ReactNode[];
  /** The prompt. */
  children?: ReactNode;
  /** Called, besides the window event, when every test passes. */
  onAllPassed?: (detail: ExercisePassedDetail) => void;
};

type Outcome =
  | { kind: "results"; results: TestResult[] }
  | { kind: "error"; message: string };

/** Why a Check produced no results. */
function noResults(result: RunResult): string {
  if (result.status === "ok") {
    return "The tests didn't run. Does your code return or exit early, or print a lot of output?";
  }
  // The console already shows the timeout or error.
  return result.status === "timeout"
    ? "The tests didn't finish in time."
    : "Your code stopped with an error, so the tests couldn't run.";
}

/** An editor for the reader's language, with Run, Check, Reset, and hints. */
export function ExerciseClient({
  id,
  code,
  hints,
  children,
  onAllPassed,
}: ExerciseClientProps) {
  const language = useCodeLanguage();
  const lesson = useExerciseLesson();
  // What each editor starts from: the starter, or the reader's saved code.
  const [initial, setInitial] = useState<Record<CodeLanguage, string>>({
    python: code.python.starter,
    javascript: code.javascript.starter,
  });
  const drafts = useRef<Record<CodeLanguage, string>>({ ...initial });
  // Per language, like the outcome, and only from each language's latest save.
  const [saveErrors, setSaveErrors] = useState<
    Partial<Record<CodeLanguage, string>>
  >({});
  const saves = useRef<Record<CodeLanguage, number>>({
    python: 0,
    javascript: 0,
  });
  // Shared with every runnable block on the page, so Python loads once.
  const runs = {
    python: useCodeRun("python"),
    javascript: useCodeRun("javascript"),
  };
  const current = runs[language];
  // Per language: the global language can change while a Check runs.
  const [checking, setChecking] = useState<ReadonlySet<CodeLanguage>>(
    new Set(),
  );
  /** Languages with a Run or Check under way, updated before any re-render. */
  const inFlight = useRef(new Set<CodeLanguage>());
  // Per language, like the console: each language's editor has its own.
  const [outcomes, setOutcomes] = useState<
    Partial<Record<CodeLanguage, Outcome>>
  >({});
  const setOutcome = (lang: CodeLanguage, outcome?: Outcome) =>
    setOutcomes((previous) => ({ ...previous, [lang]: outcome }));
  const outcome = outcomes[language];
  const [hintsShown, setHintsShown] = useState(0);
  // Editors mount the first time their language is shown, then stay mounted
  // (hidden) so switching back keeps the draft.
  const [shown, setShown] = useState<ReadonlySet<CodeLanguage>>(
    () => new Set([language]),
  );
  if (!shown.has(language)) setShown(new Set([...shown, language]));

  // Restore a signed-in reader's latest code, unless they've started editing.
  // This re-runs when they navigate back to the page, so it tracks edits
  // rather than comparing with the starter, which they may have Reset to.
  const touched = useRef(new Set<CodeLanguage>());
  const trackSlug = lesson?.track;
  const moduleSlug = lesson?.module;
  const lessonSlug = lesson?.lesson;
  useEffect(() => {
    if (!trackSlug || !moduleSlug || !lessonSlug) return;
    let current = true;
    const where = { track: trackSlug, module: moduleSlug, lesson: lessonSlug };
    fetchLatestCode(where, id).then(
      (saved) => {
        if (!current) return;
        const restored: Partial<Record<CodeLanguage, string>> = {};
        for (const lang of CODE_LANGUAGES) {
          const savedCode = saved[lang];
          if (
            savedCode !== undefined &&
            !touched.current.has(lang)
          ) {
            restored[lang] = savedCode;
            drafts.current[lang] = savedCode;
          }
        }
        setInitial((previous) => ({ ...previous, ...restored }));
      },
      (error: unknown) => console.error("Couldn't load saved code:", error),
    );
    return () => {
      current = false;
    };
  }, [trackSlug, moduleSlug, lessonSlug, id]);

  /** Saves a Check for a signed-in reader; signed out, does nothing. */
  async function save(lang: CodeLanguage, source: string, passed: number) {
    const save = ++saves.current[lang];
    const setError = (error?: string) => {
      if (save === saves.current[lang])
        setSaveErrors((previous) => ({ ...previous, [lang]: error }));
    };
    setError();
    if (!lesson) return;
    try {
      if (!(await hasSession())) return;
      const result = await recordExerciseAttempt({
        ...lesson,
        exerciseId: id,
        language: lang,
        code: source,
        testsHash: code[lang].testsHash,
        passed,
      });
      setError(result.saved ? undefined : result.error);
    } catch {
      // Offline, or a deploy retired the server action this tab calls.
      setError(
        "Couldn't save this attempt. If it keeps happening, copy your code and refresh the page.",
      );
    }
  }

  async function execute(mode: "run" | "check") {
    const lang = language;
    const runner = runs[lang];
    if (runner.busy || inFlight.current.has(lang)) return;
    inFlight.current.add(lang);
    try {
      await (mode === "run" ? runOnly(lang) : check(lang));
    } finally {
      inFlight.current.delete(lang);
    }
  }

  async function runOnly(lang: CodeLanguage) {
    setOutcome(lang);
    // Errors show in the console.
    await runs[lang].run(drafts.current[lang], {
      timeoutMs: EXERCISE_TIMEOUT_MS,
    });
  }

  async function check(lang: CodeLanguage) {
    const source = drafts.current[lang];
    setOutcome(lang);
    // An old tab may have outdated tests, so tell the reader if it's stale.
    window.dispatchEvent(new Event(CHECK_VERSION_EVENT));

    // A JavaScript syntax error would be reported inside the harness, so
    // run the reader's code alone to show where it is.
    const withTests = lang === "python" || compiles(source);
    const program = withTests
      ? buildTestProgram(lang, source, code[lang].tests)
      : source;
    const results: TestResult[] = [];
    setChecking((previous) => new Set([...previous, lang]));
    let result: RunResult | undefined;
    try {
      result = await runs[lang].run(program, {
        timeoutMs: EXERCISE_TIMEOUT_MS,
        input: false,
        onLine(line) {
          if (!withTests) return line;
          const parsed = parseResultLine(line.text);
          if (parsed.result) results.push(parsed.result);
          return parsed.output === undefined
            ? undefined
            : { ...line, text: parsed.output };
        },
      });
    } finally {
      setChecking((previous) => {
        const next = new Set(previous);
        next.delete(lang);
        return next;
      });
    }
    // Already running, or stopped by the reader or another block.
    if (!result || result.error === CANCELLED.error) return;

    // The harness reports every test, in order; anything else is a reader's
    // print that only looks like results, or a run that ended early.
    const tests = code[lang].tests;
    const complete =
      results.length === tests.length &&
      results.every((r, i) => r.name === tests[i].name);
    if (!complete) {
      setOutcome(lang, { kind: "error", message: noResults(result) });
      void save(lang, source, 0);
      return;
    }
    setOutcome(lang, { kind: "results", results });
    void save(lang, source, results.filter((r) => r.passed).length);
    if (results.every((r) => r.passed)) {
      const detail = { id, language: lang };
      onAllPassed?.(detail);
      window.dispatchEvent(new CustomEvent(EXERCISE_PASSED_EVENT, { detail }));
    }
  }

  const busy = current.busy;
  const label =
    current.status === "loading"
      ? "Loading…"
      : checking.has(language)
        ? "Checking…"
        : "Check";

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
            disabled={busy}
            onClick={() => setCodeLanguage(lang)}
            className="rounded-md px-3 py-1 text-sm font-medium text-muted transition-colors hover:text-foreground aria-pressed:bg-accent-soft aria-pressed:text-accent"
          >
            {CODE_LANGUAGE_LABELS[lang]}
          </button>
        ))}
      </div>
      {CODE_LANGUAGES.filter((lang) => shown.has(lang)).map((lang) => (
        <div key={lang} hidden={lang !== language}>
          <CodeEditor
            language={lang}
            initialCode={initial[lang]}
            resetCode={code[lang].starter}
            running={runs[lang].busy}
            onRun={() => void execute("run")}
            onChange={(text) => {
              drafts.current[lang] = text;
              touched.current.add(lang);
            }}
            actions={
              <>
                <button
                  type="button"
                  onClick={() => void execute("check")}
                  disabled={runs[lang].busy}
                  className="rounded-md bg-accent px-3 py-1 text-sm font-medium text-accent-foreground disabled:opacity-50"
                >
                  {lang === language ? label : "Check"}
                </button>
                {runs[lang].status === "running" && (
                  <button
                    type="button"
                    onClick={runs[lang].stop}
                    className="rounded-md px-3 py-1 text-sm font-medium text-muted hover:text-foreground"
                  >
                    Stop
                  </button>
                )}
              </>
            }
          />
        </div>
      ))}
      {hintsShown < hints.length && (
        <button
          type="button"
          onClick={() => setHintsShown((n) => n + 1)}
          className="not-prose my-2 rounded-md px-3 py-1 text-sm font-medium text-muted hover:text-foreground"
        >
          {hintsShown === 0 ? "Show a hint" : "Show another hint"} (
          {hintsShown + 1} of {hints.length})
        </button>
      )}
      {hintsShown > 0 && (
        <ol aria-label="Hints" className="my-2 list-decimal pl-6">
          {hints.slice(0, hintsShown).map((hint, index) => (
            <li key={index}>{hint}</li>
          ))}
        </ol>
      )}
      {current.status !== "idle" && (
        <ConsolePanel lines={current.lines} onClear={current.clear}>
          {current.pending && <InputPrompt {...current.pending} />}
        </ConsolePanel>
      )}
      <div role="status" className="not-prose mt-2 text-sm">
        {current.status === "stopped" && <p className="text-muted">Stopped.</p>}
        {outcome && <OutcomeView outcome={outcome} />}
        {saveErrors[language] && (
          <p className="text-muted">{saveErrors[language]}</p>
        )}
      </div>
    </section>
  );
}

function OutcomeView({ outcome }: { outcome: Outcome }) {
  if (outcome.kind === "error") {
    return <p className="text-danger">{outcome.message}</p>;
  }
  const passed = outcome.results.filter((r) => r.passed).length;
  const allPassed = passed === outcome.results.length;
  return (
    <>
      <p className={allPassed ? "text-success" : "text-danger"}>
        {allPassed
          ? "All tests passed!"
          : `${passed} of ${outcome.results.length} tests passed.`}
      </p>
      <ul aria-label="Test results" className="mt-1 space-y-1">
        {outcome.results.map((result, index) => (
          <li key={index} data-passed={result.passed}>
            <span className={result.passed ? "text-success" : "text-danger"}>
              {result.passed ? "✓ Passed" : "✗ Failed"}
            </span>
            {": "}
            {result.name}
            {result.message && (
              <div className="ml-4 font-mono text-xs text-muted">
                {result.message}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
