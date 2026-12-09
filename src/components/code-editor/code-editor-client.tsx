"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { basicSetup } from "codemirror";
import { autocompletion } from "@codemirror/autocomplete";
import { indentWithTab } from "@codemirror/commands";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { tags } from "@lezer/highlight";
import { Button } from "@/components/button";
import {
  CODE_LANGUAGE_LABELS,
  type CodeLanguage,
} from "@/lib/content/code-languages";

export type CodeEditorProps = {
  language: CodeLanguage;
  /** The starting code, restored by Reset unless `resetCode` is given. */
  initialCode: string;
  /** What Reset restores, when it differs from `initialCode`. */
  resetCode?: string;
  /** Called with the editor's code on Run or Mod-Enter. */
  onRun: (code: string) => void;
  /** Disables Run while a program is running. */
  running?: boolean;
  /** Turns Run off, e.g. until a type-along reader's code matches. Defaults to true. */
  canRun?: boolean;
  /** Called with the code after every edit. */
  onChange?: (code: string) => void;
  /** Extra CodeMirror extensions, read once when the editor is created. */
  extensions?: Extension[];
  /** Extra toolbar buttons after Run and Reset, such as Stop. */
  actions?: ReactNode;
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
  resetCode,
  onRun,
  running = false,
  canRun = true,
  onChange,
  extensions = [],
  actions,
}: CodeEditorProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  // The text when the editor was last torn down. Next keeps a page's state
  // when the reader navigates away but re-runs its effects when they come
  // back, so the rebuilt editor picks up where it left off.
  const keptRef = useRef<{ language: string; text: string } | null>(null);
  const appliedInitialRef = useRef(initialCode);
  // The keymap is created once, so it reads the latest props through refs.
  const onRunRef = useRef(onRun);
  const runDisabled = running || !canRun;
  const runDisabledRef = useRef(runDisabled);
  const runningRef = useRef(running);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onRunRef.current = onRun;
    runDisabledRef.current = runDisabled;
    runningRef.current = running;
    onChangeRef.current = onChange;
  });

  function run() {
    const view = viewRef.current;
    if (view && !runDisabledRef.current) {
      onRunRef.current(view.state.doc.toString());
    }
  }

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const themeSlot = new Compartment();
    const view = new EditorView({
      parent: parentRef.current!,
      state: EditorState.create({
        doc:
          keptRef.current?.language === language
            ? keptRef.current.text
            : initialCode,
        extensions: [
          keymap.of([
            {
              key: "Mod-Enter",
              // While running, fall through to the default (a new line).
              // While Run is off for another reason, swallow the key.
              run: () => {
                if (runningRef.current) return false;
                run();
                return true;
              },
            },
            indentWithTab,
          ]),
          basicSetup,
          // Suggestions would cover the Run and Check buttons below. Ctrl-Space
          // still opens them.
          autocompletion({ activateOnTyping: false }),
          languageSupport[language](),
          themeSlot.of(theme(media.matches)),
          highlighting,
          EditorView.contentAttributes.of({
            "aria-label": `${CODE_LANGUAGE_LABELS[language]} code`,
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              onChangeRef.current?.(update.state.doc.toString());
            }
          }),
          extensions,
        ],
      }),
    });
    viewRef.current = view;
    const followSite = () =>
      view.dispatch({ effects: themeSlot.reconfigure(theme(media.matches)) });
    media.addEventListener("change", followSite);
    return () => {
      media.removeEventListener("change", followSite);
      keptRef.current = { language, text: view.state.doc.toString() };
      view.destroy();
      viewRef.current = null;
    };
    // initialCode is only the first text here; the effect below swaps in a
    // new one without rebuilding the editor. That and switching `language`
    // discard the reader's edits, so render one editor per language.
  }, [language]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new starting program replaces the text but keeps the editor.
  useEffect(() => {
    const view = viewRef.current;
    if (appliedInitialRef.current === initialCode) return;
    appliedInitialRef.current = initialCode;
    if (view && view.state.doc.toString() !== initialCode)
      replace(initialCode, false);
  }, [initialCode]);

  function replace(code: string, focus: boolean) {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: code },
    });
    if (focus) view.focus();
  }

  return (
    <div className="not-prose overflow-hidden rounded-md border border-border">
      <div ref={parentRef} />
      <div className="flex gap-2 border-t border-border bg-surface px-3 py-2">
        <Button onClick={run} disabled={runDisabled}>
          {running ? "Running…" : "Run"}
        </Button>
        <Button
          variant="quiet"
          onClick={() => replace(resetCode ?? initialCode, true)}
        >
          Reset
        </Button>
        {actions}
      </div>
    </div>
  );
}
