"use client";

import { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { indentWithTab } from "@codemirror/commands";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { tags } from "@lezer/highlight";
import {
  CODE_LANGUAGE_LABELS,
  type CodeLanguage,
} from "@/lib/content/code-languages";

export type CodeEditorProps = {
  language: CodeLanguage;
  /** The starting code, restored by Reset. */
  initialCode: string;
  /** Called with the editor's code on Run or Mod-Enter. */
  onRun: (code: string) => void;
  /** Disables Run while a program is running. */
  running?: boolean;
};

const DARK_QUERY = "(prefers-color-scheme: dark)";

// Colors come from the site's CSS variables. `dark` picks CodeMirror's own
// dark defaults for what isn't styled here, such as the selection.
const theme = (dark: boolean) =>
  EditorView.theme(
    {
      "&": {
        backgroundColor: "var(--surface)",
        color: "var(--foreground)",
        fontSize: "0.875rem",
      },
      "&.cm-focused": { outline: "none" },
      ".cm-content": {
        fontFamily: "var(--font-mono)",
        caretColor: "var(--foreground)",
      },
      ".cm-cursor": { borderLeftColor: "var(--foreground)" },
      ".cm-gutters": {
        backgroundColor: "var(--surface)",
        color: "var(--muted)",
        borderRight: "1px solid var(--border)",
      },
      // Translucent, so a selection on the cursor's line still shows.
      ".cm-activeLine, .cm-activeLineGutter": {
        backgroundColor:
          "color-mix(in srgb, var(--accent-soft) 50%, transparent)",
      },
      ".cm-tooltip, .cm-panels": {
        backgroundColor: "var(--surface)",
        color: "var(--foreground)",
        borderColor: "var(--border)",
      },
    },
    { dark },
  );

const highlighting = syntaxHighlighting(
  HighlightStyle.define([
    { tag: [tags.keyword, tags.operatorKeyword], color: "var(--accent)" },
    { tag: [tags.string, tags.special(tags.string)], color: "var(--success)" },
    { tag: [tags.number, tags.bool, tags.null], color: "var(--danger)" },
    { tag: tags.comment, color: "var(--muted)", fontStyle: "italic" },
    {
      tag: [
        tags.function(tags.variableName),
        tags.definition(tags.variableName),
      ],
      fontWeight: "600",
    },
  ]),
);

const languageSupport = { javascript, python };

/** CodeMirror editor with Run and Reset. Import <CodeEditor> instead. */
export function CodeEditorClient({
  language,
  initialCode,
  onRun,
  running = false,
}: CodeEditorProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  // The keymap is created once, so it reads the latest props through refs.
  const onRunRef = useRef(onRun);
  const runningRef = useRef(running);
  useEffect(() => {
    onRunRef.current = onRun;
    runningRef.current = running;
  });

  function run() {
    const view = viewRef.current;
    if (view && !runningRef.current) {
      onRunRef.current(view.state.doc.toString());
    }
  }

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const themeSlot = new Compartment();
    const view = new EditorView({
      parent: parentRef.current!,
      state: EditorState.create({
        doc: initialCode,
        extensions: [
          keymap.of([
            {
              key: "Mod-Enter",
              // While running, fall through to the default (a new line).
              run: () => {
                if (runningRef.current) return false;
                run();
                return true;
              },
            },
            indentWithTab,
          ]),
          basicSetup,
          languageSupport[language](),
          themeSlot.of(theme(media.matches)),
          highlighting,
          EditorView.contentAttributes.of({
            "aria-label": `${CODE_LANGUAGE_LABELS[language]} code`,
          }),
        ],
      }),
    });
    viewRef.current = view;
    const followSite = () =>
      view.dispatch({ effects: themeSlot.reconfigure(theme(media.matches)) });
    media.addEventListener("change", followSite);
    return () => {
      media.removeEventListener("change", followSite);
      view.destroy();
      viewRef.current = null;
    };
    // initialCode is read once here; the effect below swaps in a new one
    // without rebuilding the editor. Both discard the reader's edits, so
    // render one editor per language rather than switching `language`.
  }, [language]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new starting program replaces the text but keeps the editor.
  useEffect(() => {
    const view = viewRef.current;
    if (view && view.state.doc.toString() !== initialCode) reset(false);
  }, [initialCode]); // eslint-disable-line react-hooks/exhaustive-deps

  function reset(focus = true) {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: initialCode },
    });
    if (focus) view.focus();
  }

  return (
    <div className="not-prose overflow-hidden rounded-md border border-border">
      <div ref={parentRef} />
      <div className="flex gap-2 border-t border-border bg-surface px-3 py-2">
        <button
          type="button"
          onClick={run}
          disabled={running}
          className="rounded-md bg-accent px-3 py-1 text-sm font-medium text-accent-foreground disabled:opacity-50"
        >
          {running ? "Running…" : "Run"}
        </button>
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-md px-3 py-1 text-sm font-medium text-muted hover:text-foreground"
        >
          Reset
        </button>
      </div>
    </div>
  );
}
