"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  CodeEditor,
  ConsolePanel,
  EditorPlaceholder,
  InputPrompt,
  type RunResult,
} from "@/components/code-editor";
import {
  useCodeRun,
  type RunStatus,
} from "@/components/code-editor/use-code-run";
import {
  CODE_LANGUAGE_LABELS,
  type CodeLanguage,
} from "@/lib/content/code-languages";
import { matchesTarget } from "./type-along";

// Loaded on demand, like <CodeEditor>, so CodeMirror stays out of the page
// until the reader opens a type-along block.
const TypeAlongEditor = dynamic(
  () => import("./type-along-editor").then((mod) => mod.TypeAlongEditor),
  { ssr: false, loading: EditorPlaceholder },
);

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
 * One language's code in a <CodeTabs>. It shows the highlighted code until
 * the reader runs it, then swaps in the editor with a console below.
 */
export function RunnablePanel({
  language,
  code,
  program,
  outputs,
  typeAlong,
}: RunnablePanelProps) {
  const label = CODE_LANGUAGE_LABELS[language];
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [skipped, setSkipped] = useState(false);
  // Once the typed code has matched, the reader may change it and run again.
  const [unlocked, setUnlocked] = useState(false);
  const [notice, setNotice] = useState<string>();
  const { lines, status, busy, result, pending, run, preload, stop, clear } =
    useCodeRun(language);
  const editorRef = useRef<HTMLDivElement>(null);

  // The button that opened the editor is gone, so keep focus in the block.
  useEffect(() => {
    if (open) editorRef.current?.focus();
  }, [open]);

  const onPasteBlocked = useCallback(() => setNotice(PASTE_BLOCKED), []);
  const onChange = (value: string) => {
    setTyped(value);
    setNotice(undefined);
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
      {open ? (
        <div
          ref={editorRef}
          tabIndex={-1}
          aria-label={`${label} editor`}
          role="group"
          className="flex flex-col gap-3 outline-none"
        >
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
          {status !== "idle" && (
            <ConsolePanel lines={lines} onClear={clear}>
              {pending && <InputPrompt {...pending} />}
            </ConsolePanel>
          )}
        </div>
      ) : (
        <>
          {program}
          <div>
            <button
              type="button"
              onClick={() => {
                setOpen(true);
                // A type-along reader runs later: load the runner while they type.
                if (typeAlong) preload();
                else void run(code);
              }}
              className="rounded-md bg-accent px-3 py-1 text-sm font-medium text-accent-foreground"
            >
              {typeAlong ? "Type it yourself" : "Run"}
            </button>
          </div>
        </>
      )}
      {outputs.length > 0 &&
        (open ? (
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium text-muted">Expected output</p>
            {outputs}
          </div>
        ) : (
          outputs
        ))}
      {/* Always rendered, so screen readers hear every change. */}
      <p role="status" className={message ? "text-sm text-muted" : "sr-only"}>
        {message}
      </p>
    </>
  );
}
