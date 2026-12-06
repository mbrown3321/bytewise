"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CodeLanguage } from "@/lib/content/code-languages";
import { CANCELLED } from "@/lib/runner/protocol";
import type { OutputLine, Runner, RunResult } from "@/lib/runner/types";
import { usePendingInput } from "./input-prompt";

/*
 * Runs code from an editor and collects what it prints: the runner, the
 * console lines, input() prompts, and what's happening now.
 *
 * Every block on a page shares one runner per language, so Python loads once
 * per page. The runner code is imported on the first run, so it stays out of
 * pages until a reader runs something, and the runner is disposed when the
 * last block using it unmounts. Python's runner runs one program at a time,
 * so starting a run in one block cancels a run in another.
 */

/** How long a program may run, not counting time waiting for input. */
export const RUN_TIMEOUT_MS = 10_000;

/** A runner that may load ahead of its first run, like Python's. */
type SharedRunner = Runner & { preload?(): Promise<void> };

const loaders: Record<CodeLanguage, () => Promise<SharedRunner>> = {
  javascript: () =>
    import("@/lib/runner/js-runner").then((mod) => mod.createJsRunner()),
  python: () =>
    import("@/lib/runner/py-runner").then((mod) => mod.createPyRunner()),
};

/**
 * How long an unused runner is kept, so moving to the next lesson reuses it
 * (the old page unmounts before the new one mounts) instead of reloading Python.
 */
const DISPOSE_DELAY_MS = 30_000;

type Shared = {
  users: number;
  runner?: Promise<SharedRunner>;
  disposeTimer?: ReturnType<typeof setTimeout>;
};
const shared = new Map<CodeLanguage, Shared>();

function entryFor(language: CodeLanguage) {
  let entry = shared.get(language);
  if (!entry) shared.set(language, (entry = { users: 0 }));
  return entry;
}

function retain(language: CodeLanguage) {
  const entry = entryFor(language);
  clearTimeout(entry.disposeTimer);
  entry.users++;
}

const dispose = (entry: Shared) =>
  void entry.runner?.then((runner) => runner.dispose()).catch(() => {});

function release(language: CodeLanguage) {
  const entry = shared.get(language);
  if (!entry || --entry.users > 0) return;
  entry.disposeTimer = setTimeout(() => {
    if (shared.get(language) !== entry || entry.users > 0) return;
    shared.delete(language);
    dispose(entry);
  }, DISPOSE_DELAY_MS);
}

function getRunner(language: CodeLanguage) {
  const entry = entryFor(language);
  entry.runner ??= loaders[language]().catch((error: unknown) => {
    // Let the next run try again, e.g. after a failed chunk download.
    entry.runner = undefined;
    throw error;
  });
  return entry.runner;
}

/** Disposes every shared runner. For tests. */
export function resetSharedRunners() {
  for (const entry of shared.values()) {
    clearTimeout(entry.disposeTimer);
    dispose(entry);
  }
  shared.clear();
}

export type RunStatus =
  /** Nothing has run yet. */
  | "idle"
  /** Downloading the runner or its interpreter (Python's first run). */
  | "loading"
  | "running"
  /** The last run finished; see `result`. */
  | "done"
  /** The reader stopped the last run. */
  | "stopped";

export type RunCallOptions = {
  /** Overrides RUN_TIMEOUT_MS for this run. */
  timeoutMs?: number;
  /**
   * Sees each output line first: return the line to show (possibly
   * changed), or undefined to hide it, e.g. a test harness's result line.
   */
  onLine?: (line: OutputLine) => OutputLine | undefined;
  /** Whether input() may prompt the reader. Defaults to true. */
  input?: boolean;
};

export function useCodeRun(language: CodeLanguage) {
  const [lines, setLines] = useState<OutputLine[]>([]);
  const [status, setStatus] = useState<RunStatus>("idle");
  const [result, setResult] = useState<RunResult>();
  const { pending, onInput, clear: clearInput } = usePendingInput();
  const controller = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    retain(language);
    return () => {
      controller.current?.abort();
      release(language);
    };
  }, [language]);

  const busy = status === "loading" || status === "running";

  const run = useCallback(
    /** Resolves with the run's result, or undefined if a run was already going. */
    async (
      code: string,
      { timeoutMs = RUN_TIMEOUT_MS, onLine, input = true }: RunCallOptions = {},
    ): Promise<RunResult | undefined> => {
      // One run at a time per block.
      if (controller.current) return undefined;
      const abort = new AbortController();
      controller.current = abort;
      setLines([]);
      setResult(undefined);
      setStatus("loading");
      let outcome: RunResult;
      try {
        const runner = await getRunner(language);
        outcome = await runner.run(code, {
          timeoutMs,
          signal: abort.signal,
          onOutput: (line) => {
            const shown = onLine ? onLine(line) : line;
            if (shown) setLines((previous) => [...previous, shown]);
          },
          onInput: input ? onInput : undefined,
          onStatus: setStatus,
        });
      } catch (error) {
        outcome = {
          status: "error",
          error: `The code runner failed to load: ${String(error)}`,
        };
      }
      clearInput();
      controller.current = undefined;
      // A stopped run says so in the status, not as an error in the output.
      // Python runs one program at a time, so another block's run cancels
      // this one too.
      const stopped = abort.signal.aborted || outcome.error === CANCELLED.error;
      if (outcome.error && !stopped) {
        const { error } = outcome;
        setLines((previous) => [
          ...previous,
          { stream: "stderr", text: error },
        ]);
      }
      setResult(outcome);
      setStatus(stopped ? "stopped" : "done");
      return outcome;
    },
    [language, onInput, clearInput],
  );

  /** Starts loading the runner (and Python's interpreter) before the first run. */
  const preload = useCallback(() => {
    void getRunner(language)
      .then((runner) => runner.preload?.())
      .catch(() => {});
  }, [language]);

  const stop = useCallback(() => controller.current?.abort(), []);
  const clear = useCallback(() => setLines([]), []);

  return { lines, status, busy, result, pending, run, preload, stop, clear };
}
