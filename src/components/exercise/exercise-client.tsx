"use client";

import { useRef, useState, type ReactNode } from "react";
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
import { compiles } from "@/lib/runner/execute";
import { CANCELLED } from "@/lib/runner/protocol";
import type { RunResult } from "@/lib/runner/types";

export type ExerciseCode = { starter: string; tests: TestCase[] };

export type ExercisePassedDetail = { id: string; language: CodeLanguage };

/**
 * Dispatched on `window` when every test of an exercise passes, with an
 * ExercisePassedDetail. Attempt tracking (MAT-112) listens for it.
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

type Outcome = { language: CodeLanguage } & (
  | { kind: "results"; results: TestResult[] }
  | { kind: "error"; message: string }
);

/** Why a Check produced no results. */
function noResults(result: RunResult): string {
  if (result.status === "ok") {
    return "The tests didn't run. Does your code return or exit early, or print a lot of output?";
  }
  if (result.status === "timeout")
    return result.error ?? "The code took too long.";
  return `Your code stopped with an error, so the tests couldn't run: ${result.error}`;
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
  const drafts = useRef<Record<CodeLanguage, string>>({
    python: code.python.starter,
    javascript: code.javascript.starter,
  });
  // Shared with every runnable block on the page, so Python loads once.
  const runs = {
    python: useCodeRun("python"),
    javascript: useCodeRun("javascript"),
  };
  const current = runs[language];
  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>();
  const [hintsShown, setHintsShown] = useState(0);
  // Editors mount the first time their language is shown, then stay mounted
  // (hidden) so switching back keeps the draft.
  const [shown, setShown] = useState<ReadonlySet<CodeLanguage>>(
    () => new Set([language]),
  );
  if (!shown.has(language)) setShown(new Set([...shown, language]));

  async function execute(mode: "run" | "check") {
    const lang = language;
    const runner = runs[lang];
    if (runner.busy) return;
    const source = drafts.current[lang];
    setOutcome(undefined);
    if (mode === "run") {
      // Errors show in the console.
      await runner.run(source, { timeoutMs: EXERCISE_TIMEOUT_MS });
      return;
    }

    // A JavaScript syntax error would be reported inside the harness, so
    // run the reader's code alone to show where it is.
    const withTests = lang === "python" || compiles(source);
    const program = withTests
      ? buildTestProgram(lang, source, code[lang].tests)
      : source;
    let results: TestResult[] | undefined;
    setChecking(true);
    let result: RunResult | undefined;
    try {
      result = await runner.run(program, {
        timeoutMs: EXERCISE_TIMEOUT_MS,
        input: false,
        onLine(line) {
          if (!withTests) return line;
          const parsed = parseResultLine(line.text);
          if (parsed.results) results = parsed.results;
          return parsed.output === undefined
            ? undefined
            : { ...line, text: parsed.output };
        },
      });
    } finally {
      setChecking(false);
    }
    // Already running, or stopped by the reader or another block.
    if (!result || result.error === CANCELLED.error) return;

    // The harness reports every test, by name; anything else is a reader's
    // print that only looks like results.
    const tests = code[lang].tests;
    if (
      results &&
      (results.length !== tests.length ||
        results.some((r, i) => r.name !== tests[i].name))
    ) {
      results = undefined;
    }
    if (!results) {
      setOutcome({ language: lang, kind: "error", message: noResults(result) });
      return;
    }
    setOutcome({ language: lang, kind: "results", results });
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
      : checking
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
            initialCode={code[lang].starter}
            running={runs[lang].busy}
            onRun={() => void execute("run")}
            onChange={(text) => (drafts.current[lang] = text)}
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
        {outcome?.language === language && <OutcomeView outcome={outcome} />}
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
