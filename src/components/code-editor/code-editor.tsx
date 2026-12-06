"use client";

import dynamic from "next/dynamic";

/** What shows while an editor's code downloads. */
export function EditorPlaceholder() {
  return (
    <div
      role="status"
      aria-label="Loading editor"
      className="h-32 animate-pulse rounded-md border border-border bg-surface"
    />
  );
}

/**
 * The code editor, loaded on demand so CodeMirror stays out of pages that
 * don't render one. CodeMirror needs the DOM, so it renders only in the browser.
 */
export const CodeEditor = dynamic(
  () => import("./code-editor-client").then((mod) => mod.CodeEditorClient),
  {
    ssr: false,
    loading: EditorPlaceholder,
  },
);
