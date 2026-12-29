"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/button";
import {
  CodeEditor,
  ConsolePanel,
  InputPrompt,
} from "@/components/code-editor";
import { useLessonId } from "@/components/lesson-id";
import type { CodeLanguage } from "@/lib/content/code-languages";
import { keepDraft, removeDraft } from "@/lib/exercise/drafts";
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
  /** Code they wrote signed out in this tab, shown unless they've started editing. */
  draft?: string;
  /** Their latest saved code, shown unless there's a draft or an edit. */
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
  draft: storedDraft,
  saved,
  onBusyChange,
  onAllPassed,
  children,
}: ExercisePanelProps) {
  const lessonId = useLessonId();
  const draftItem = lessonId && { lessonId, exerciseId: id, language };
  // Whether the draft was saved to the account, or dropped for its code.
  const [draftSettled, setDraftSettled] = useState(false);
  const { runner, status, outcome, saveError, run, check } = useExercise({
    id,
    language,
    code,
    onBusyChange,
    onAllPassed,
    onSaved(source) {
      if (draftItem) removeDraft(draftItem, source);
      setDraftSettled(true);
    },
  });
  // What the editor starts from: the reader's code, or the starter.
  const [initial, setInitial] = useState(storedDraft ?? saved ?? code.starter);
  // Changed to rebuild the editor from `initial`, dropping its text.
  const [editorKey, setEditorKey] = useState(0);
  const latestEditor = useRef(editorKey);
  const draft = useRef(initial);
  // Whether the editor's text has changed since it mounted: an edit, a Reset,
  // or a restore, which the editor reports as a change too. Saved code
  // arrives again each time the reader navigates back to the page, so it
  // replaces the text at most once and never an edit. Comparing with the
  // starter wouldn't do: the reader may have Reset to it.
  const touched = useRef(storedDraft !== undefined);

  useEffect(() => {
    const restored = storedDraft ?? saved;
    if (restored === undefined || touched.current) return;
    // The editor may not have loaded yet, and then it won't report a change.
    if (storedDraft !== undefined) touched.current = true;
    draft.current = restored;
    setInitial(restored);
  }, [storedDraft, saved]);

  function handleChange(text: string) {
    // The editor showSaved replaced can still be applying the draft.
    if (editorKey !== latestEditor.current) return;
    draft.current = text;
    touched.current = true;
    if (draftItem) keepDraft(draftItem, text, code.starter);
  }

  // The draft is shown, as the only copy; the account keeps the saved code.
  const hidesSaved =
    !draftSettled &&
    storedDraft !== undefined &&
    saved !== undefined &&
    storedDraft !== saved;

  function showSaved(saved: string) {
    if (draftItem) removeDraft(draftItem);
    setDraftSettled(true);
    touched.current = true;
    draft.current = saved;
    setInitial(saved);
    latestEditor.current = editorKey + 1;
    setEditorKey(latestEditor.current);
  }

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
        key={editorKey}
        language={language}
        initialCode={initial}
        resetCode={code.starter}
        running={busy}
        onRun={(text) => void run(text)}
        onChange={handleChange}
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
      {hidesSaved && (
        <div className="not-prose my-2 text-sm text-muted">
          <p>
            This is what you wrote before logging in. Your account has different
            code saved, which your next Check will replace.
          </p>
          <Button
            variant="quiet"
            disabled={busy}
            onClick={() => showSaved(saved)}
          >
            Use saved code instead
          </Button>
        </div>
      )}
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
