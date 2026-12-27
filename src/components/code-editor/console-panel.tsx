"use client";

import clsx from "clsx";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import type { OutputLine } from "@/lib/runner/types";

type ConsolePanelProps = {
  lines: OutputLine[];
  onClear: () => void;
  /** Rendered after the output, e.g. the inline input() prompt (MAT-110). */
  children?: ReactNode;
};

function followOutput(log: HTMLElement | null, pinned: boolean) {
  if (log && pinned) log.scrollTop = log.scrollHeight;
}

/** Program output under the editor: stdout in the normal color, stderr in red. */
export function ConsolePanel({ lines, onClear, children }: ConsolePanelProps) {
  const logRef = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  // Follow new output unless the reader has scrolled up to look back.
  useLayoutEffect(() => {
    followOutput(logRef.current, pinned.current);
  }, [lines, children]);

  // And when the log changes size: a hidden console (an exercise's other
  // language) loses its scroll position and gets it back when shown again.
  useEffect(() => {
    const log = logRef.current;
    if (!log || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() =>
      followOutput(log, pinned.current),
    );
    observer.observe(log);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      aria-label="Console"
      className="not-prose rounded-md border border-border bg-surface"
    >
      <div className="flex items-center justify-between border-b border-border px-3 py-1">
        <span className="text-xs font-medium text-muted">Console</span>
        <button
          type="button"
          onClick={onClear}
          disabled={lines.length === 0}
          className="text-xs text-muted hover:text-foreground disabled:opacity-50"
        >
          Clear
        </button>
      </div>
      <div
        ref={logRef}
        role="log"
        onScroll={(event) => {
          const log = event.currentTarget;
          pinned.current =
            log.scrollHeight - log.scrollTop - log.clientHeight < 8;
        }}
        className="max-h-64 overflow-auto px-3 py-2 font-mono text-sm whitespace-pre-wrap"
      >
        {lines.map((line, index) => (
          <div
            key={index}
            data-stream={line.stream}
            // min-h keeps blank lines (print()) visible.
            className={clsx(
              "min-h-lh",
              line.stream === "stderr" && "text-danger",
            )}
          >
            {line.text}
          </div>
        ))}
        {children}
      </div>
    </section>
  );
}
