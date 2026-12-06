"use client";

import {
  lazy,
  Suspense,
  useCallback,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { ConsolePanel, InputPrompt, type RunResult } from "@/components/code-editor";
import {
  useCodeRun,
  type RunStatus,
} from "@/components/code-editor/use-code-run";
import {
  CODE_LANGUAGE_LABELS,
  type CodeLanguage,
} from "@/lib/content/code-languages";
import { matchesTarget } from "./type-along";

// CodeMirror needs the DOM, so the editors load in the browser only, after
// hydration. The highlighted code stands in until then, so nothing jumps.
const CodeEditor = lazy(() =>
  import("@/components/code-editor/code-editor-client").then((mod) => ({
    default: mod.CodeEditorClient,
  })),
);
const TypeAlongEditor = lazy(() =>
  import("./type-along-editor").then((mod) => ({ default: mod.TypeAlongEditor })),
);

const noop = () => () => {};
/** False during server rendering and hydration, true after. */
const useHydrated = () =>
  useSyncExternalStore(noop, () => true, () => false);

type RunnablePanelProps = {
  language: CodeLanguage;
  code: string;
  program: ReactNode;
  outputs: ReactNode[];
  typeAlong: boolean;
};

const PASTE_BLOCKED =
  "Pasting is off here: typing the code is how it sticks. Stuck? Use Skip.";

function describe(
  status: RunStatus,
  result: RunResult | undefined,
  label: string,
): string {
  switch (status) {
    case "loading":
      return `Loading ${label}…`;
    case "running":
      return "Running…";
    case "done":
      if (result?.status === "ok") return "Finished.";
      if (result?.status === "timeout") return "Stopped: it took too long.";
      return "Finished with an error.";
    case "stopped":
      return "Stopped.";
    default:
      return "";
  }
}

const buttonClass =
  "rounded-md px-3 py-1 text-sm font-medium text-muted hover:text-foreground";

/**
 * One language's code in a <CodeTabs>: an editor with a Run button, and a
 * console below once it runs. Before the editor loads (and without
 * JavaScript) it shows the highlighted code.
 */
export function RunnablePanel({
  language,
  code,
  program,
  outputs,
  typeAlong,
}: RunnablePanelProps) {
  const label = CODE_LANGUAGE_LABELS[language];
  const hydrated = useHydrated();
  const [typed, setTyped] = useState("");
  const [skipped, setSkipped] = useState(false);
  // Once the typed code has matched, the reader may change it and run again.
  const [unlocked, setUnlocked] = useState(false);
  const [notice, setNotice] = useState<string>();
  const { lines, status, busy, result, pending, run, preload, stop, clear } =
    useCodeRun(language);

  const onPasteBlocked = useCallback(() => setNotice(PASTE_BLOCKED), []);
  const onChange = (value: string) => {
    setTyped(value);
    setNotice(undefined);
    // Load the runner while they type, so Run is quick once it matches.
    if (value) preload();
    if (matchesTarget(value, code)) setUnlocked(true);
  };

  const typing = typeAlong && !skipped && !unlocked;
  const matches = typeAlong && !skipped && matchesTarget(typed, code);
  const message =
    notice ??
    (describe(status, result, label) ||
      (matches ? "Your code matches. Run it!" : ""));

  const actions = (
    <>
      {/* Stopping can't interrupt Python's download, so only offer it once code runs. */}
      {status === "running" && (
        <button type="button" onClick={stop} className={buttonClass}>
          Stop
        </button>
      )}
      {typing && (
        <button
          type="button"
          onClick={() => setSkipped(true)}
          className={buttonClass}
        >
          Skip
        </button>
      )}
    </>
  );

  const editorProps = {
    language,
    onRun: (value: string) => {
      setNotice(undefined);
      void run(value);
    },
    running: busy,
    actions,
  };

  return (
    <>
      {hydrated ? (
        <div
          role="group"
          aria-label={`${label} editor`}
          className="flex flex-col gap-3"
        >
          <Suspense fallback={program}>
            {typeAlong ? (
              <>
                {typing && (
                  <p className="text-sm text-muted">
                    Type the code yourself. Run turns on when it matches.
                  </p>
                )}
                <TypeAlongEditor
                  {...editorProps}
                  initialCode={skipped ? code : ""}
                  target={code}
                  canRun={!typing}
                  onChange={onChange}
                  onPasteBlocked={onPasteBlocked}
                  guiding={typing}
                />
              </>
            ) : (
              <CodeEditor {...editorProps} initialCode={code} />
            )}
          </Suspense>
          {status !== "idle" && (
            <ConsolePanel lines={lines} onClear={clear}>
              {pending && <InputPrompt {...pending} />}
            </ConsolePanel>
          )}
        </div>
      ) : (
        program
      )}
      {outputs.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium text-muted">Expected output</p>
          {outputs}
        </div>
      )}
      {/* Always rendered, so screen readers hear every change. */}
      <p role="status" className={message ? "text-sm text-muted" : "sr-only"}>
        {message}
      </p>
    </>
  );
}
