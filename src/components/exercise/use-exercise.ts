"use client";

import { useRef, useState } from "react";
import { useCodeRun } from "@/components/code-editor/use-code-run";
import type { CodeLanguage } from "@/lib/content/code-languages";
import { recordExerciseAttempt } from "@/lib/exercise/actions";
import {
  buildTestProgram,
  isCompleteReport,
  parseResultLine,
  type TestCase,
  type TestResult,
} from "@/lib/exercise/harness";
import { confirmReader } from "@/lib/profile/reader";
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

/** What the exercise is doing in this language. */
export type ExerciseStatus = "idle" | "running" | "checking";

export type Outcome =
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

type UseExerciseOptions = {
  id: string;
  language: CodeLanguage;
  code: ExerciseCode;
  /** Told whenever a Run or Check starts or ends. */
  onBusyChange?: (busy: boolean) => void;
  /** Called, besides the window event, when every test passes. */
  onAllPassed?: (detail: ExercisePassedDetail) => void;
};

/**
 * Run and Check for one language of an exercise: runs the reader's code or
 * its tests, keeps the outcome, and saves each Check for a signed-in reader.
 */
export function useExercise({
  id,
  language,
  code,
  onBusyChange,
  onAllPassed,
}: UseExerciseOptions) {
  const lesson = useExerciseLesson();
  // Shared with every runnable block on the page, so Python loads once.
  const runner = useCodeRun(language);
  const [status, setStatusState] = useState<ExerciseStatus>("idle");
  // The same status, updated at once, so a second click or Mod-Enter that
  // lands before React re-renders (the editor's keymap reads its props
  // through refs updated in an effect) is ignored.
  const statusRef = useRef<ExerciseStatus>("idle");
  const [outcome, setOutcome] = useState<Outcome>();
  const [saveError, setSaveError] = useState<string>();
  const saves = useRef(0);

  function setStatus(next: ExerciseStatus) {
    statusRef.current = next;
    setStatusState(next);
    onBusyChange?.(next !== "idle");
  }

  /** Saves a Check for a signed-in reader; signed out, does nothing. */
  async function save(source: string, passed: number) {
    const save = ++saves.current;
    // Only the latest save's error shows.
    const setError = (error?: string) => {
      if (save === saves.current) setSaveError(error);
    };
    setError();
    if (!lesson) return;
    try {
      if (!(await confirmReader())) return;
      const result = await recordExerciseAttempt({
        ...lesson,
        exerciseId: id,
        language,
        code: source,
        testsHash: code.testsHash,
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

  async function start(next: ExerciseStatus, work: () => Promise<unknown>) {
    if (statusRef.current !== "idle") return;
    setStatus(next);
    setOutcome(undefined);
    try {
      await work();
    } finally {
      setStatus("idle");
    }
  }

  async function runTests(source: string) {
    // An old tab may have outdated tests, so tell the reader if it's stale.
    window.dispatchEvent(new Event(CHECK_VERSION_EVENT));

    // A JavaScript syntax error would be reported inside the harness, so
    // run the reader's code alone to show where it is.
    const withTests = language === "python" || compiles(source);
    const program = withTests
      ? buildTestProgram(language, source, code.tests)
      : source;
    const results: TestResult[] = [];
    const result = await runner.run(program, {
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
    // Already running, or stopped by the reader or another block.
    if (!result || result.error === CANCELLED.error) return;

    if (!isCompleteReport(code.tests, results)) {
      setOutcome({ kind: "error", message: noResults(result) });
      void save(source, 0);
      return;
    }
    setOutcome({ kind: "results", results });
    void save(source, results.filter((r) => r.passed).length);
    if (results.every((r) => r.passed)) {
      const detail = { id, language };
      onAllPassed?.(detail);
      window.dispatchEvent(new CustomEvent(EXERCISE_PASSED_EVENT, { detail }));
    }
  }

  return {
    runner,
    status,
    outcome,
    saveError,
    /** Runs the reader's code alone; errors show in the console. */
    run: (source: string) =>
      start("running", () =>
        runner.run(source, { timeoutMs: EXERCISE_TIMEOUT_MS }),
      ),
    /** Runs the hidden tests against the reader's code and saves the attempt. */
    check: (source: string) => start("checking", () => runTests(source)),
  };
}
