"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/button";
import {
  CodeEditor,
  ConsolePanel,
  InputPrompt,
} from "@/components/code-editor";
import type { CodeLanguage } from "@/lib/content/code-languages";
import {
  useExercise,
  type ExerciseCode,
  type ExercisePassedDetail,
  type Outcome,
} from "./use-exercise";

type ExercisePanelProps = {
  id: string;
  language: CodeLanguage;
  code: ExerciseCode;
  /** The reader's latest saved code, shown unless they've started editing. */
  saved?: string;
  /** Told whenever a Run or Check starts or ends. */
  onBusyChange?: (busy: boolean) => void;
  onAllPassed?: (detail: ExercisePassedDetail) => void;
  /** Shown between the editor and the console: the hints. */
  children?: ReactNode;
};

/** One language of an exercise: its editor, console, results, and save status. */
export function ExercisePanel({
  id,
  language,
  code,
  saved,
  onBusyChange,
  onAllPassed,
  children,
}: ExercisePanelProps) {
  const { runner, status, outcome, saveError, run, check } = useExercise({
    id,
    language,
    code,
    onBusyChange,
    onAllPassed,
  });
  // What the editor starts from: the starter, or the reader's saved code.
  const [initial, setInitial] = useState(saved ?? code.starter);
  const draft = useRef(initial);
  // Whether the editor's text has changed since it mounted: an edit, a Reset,
  // or a restore, which the editor reports as a change too. Saved code
  // arrives again each time the reader navigates back to the page, so it
  // replaces the text at most once and never an edit. Comparing with the
  // starter wouldn't do: the reader may have Reset to it.
  const touched = useRef(false);

  useEffect(() => {
    if (saved === undefined || touched.current) return;
    draft.current = saved;
    setInitial(saved);
  }, [saved]);

  const busy = status !== "idle";

  const label =
    runner.status === "loading"
      ? "Loading…"
      : status === "checking"
        ? "Checking…"
        : "Check";

  return (
    <>
      <CodeEditor
        language={language}
        initialCode={initial}
        resetCode={code.starter}
        running={busy}
        onRun={(text) => void run(text)}
        onChange={(text) => {
          draft.current = text;
          touched.current = true;
        }}
        actions={
          <>
            <Button onClick={() => void check(draft.current)} disabled={busy}>
              {label}
            </Button>
            {runner.status === "running" && (
              <Button variant="quiet" onClick={runner.stop}>
                Stop
              </Button>
            )}
          </>
        }
      />
      {children}
      {runner.status !== "idle" && (
        <ConsolePanel lines={runner.lines} onClear={runner.clear}>
          {runner.pending && <InputPrompt {...runner.pending} />}
        </ConsolePanel>
      )}
      <div role="status" className="not-prose mt-2 text-sm">
        {runner.status === "stopped" && <p className="text-muted">Stopped.</p>}
        {outcome && <OutcomeView outcome={outcome} />}
        {saveError && <p className="text-muted">{saveError}</p>}
      </div>
    </>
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
