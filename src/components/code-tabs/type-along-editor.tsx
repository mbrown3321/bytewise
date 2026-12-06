"use client";

import { useEffect, useState } from "react";
import { insertNewline } from "@codemirror/commands";
import { EditorState, Prec, RangeSetBuilder } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  keymap,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";
import {
  CodeEditorClient,
  type CodeEditorProps,
} from "@/components/code-editor/code-editor-client";
import { ghostText } from "./type-along";

// The editor for type-along blocks. It's loaded on demand, like <CodeEditor>,
// so CodeMirror stays out of the page until the reader starts typing.

class GhostWidget extends WidgetType {
  constructor(readonly text: string) {
    super();
  }
  eq(other: GhostWidget) {
    return other.text === this.text;
  }
  toDOM() {
    const span = document.createElement("span");
    span.className = "cm-ghost";
    span.setAttribute("aria-hidden", "true");
    span.textContent = this.text;
    return span;
  }
  ignoreEvent() {
    return false;
  }
}

const mismatch = Decoration.line({ class: "cm-ghost-mismatch" });

/**
 * Shows the target code faintly after what's been typed, line by line, while
 * `guiding()` is true.
 */
function ghost(target: string, guiding: () => boolean) {
  function build(view: EditorView): DecorationSet {
    if (!guiding()) return Decoration.none;
    const { doc } = view.state;
    const { suffixes, rest } = ghostText(doc.toString(), target);
    const builder = new RangeSetBuilder<Decoration>();
    suffixes.forEach((suffix, index) => {
      const line = doc.line(index + 1);
      const last = index === suffixes.length - 1;
      if (suffix === null) builder.add(line.from, line.from, mismatch);
      // The lines still to type hang off the last line; .cm-content keeps
      // newlines (white-space: pre), so they show as lines below it.
      const text = [suffix ?? "", ...(last ? rest : [])].join("\n");
      if (text) {
        builder.add(
          line.to,
          line.to,
          Decoration.widget({ widget: new GhostWidget(text), side: 1 }),
        );
      }
    });
    return builder.finish();
  }

  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = build(view);
      }
      update(update: ViewUpdate) {
        if (update.docChanged) this.decorations = build(update.view);
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}

const ghostTheme = EditorView.theme({
  ".cm-ghost": { color: "var(--muted)", opacity: "0.6" },
  ".cm-ghost-mismatch": {
    backgroundColor: "color-mix(in srgb, var(--danger) 12%, transparent)",
  },
});

/** Drops pasted and dropped text, so the reader types the code themselves. */
const blockPaste = (onBlocked: () => void, guiding: () => boolean) =>
  EditorState.transactionFilter.of((tr) => {
    if (
      guiding() &&
      (tr.isUserEvent("input.paste") || tr.isUserEvent("input.drop"))
    ) {
      queueMicrotask(onBlocked);
      return [];
    }
    return tr;
  });

// The reader types exactly what they see: no closing brackets added for them
// and no automatic indentation, which would make their code differ from the
// target (Python's indent of 4 against the editor's 2, or a doubled `}`).
const literalTyping = [
  Prec.highest(
    EditorState.languageData.of(() => [{ closeBrackets: { brackets: [] } }]),
  ),
  Prec.high(keymap.of([{ key: "Enter", run: insertNewline }])),
];

function typeAlongExtensions(
  target: string,
  onPasteBlocked: () => void,
  initiallyGuiding: boolean,
) {
  let guiding = initiallyGuiding;
  const isGuiding = () => guiding;
  return {
    extensions: [
      ghost(target, isGuiding),
      ghostTheme,
      blockPaste(onPasteBlocked, isGuiding),
      literalTyping,
    ],
    setGuiding: (value: boolean) => {
      guiding = value;
    },
  };
}

export type TypeAlongEditorProps = CodeEditorProps & {
  /** The code the reader types out. */
  target: string;
  /** Called when the reader tries to paste or drop text in. */
  onPasteBlocked: () => void;
  /**
   * Whether the reader is still typing along: the target shows and pasting
   * is blocked. Once false (after Skip, or once the code has matched), it's
   * a normal editor.
   */
  guiding: boolean;
};

export function TypeAlongEditor({
  target,
  onPasteBlocked,
  guiding,
  ...props
}: TypeAlongEditorProps) {
  // The editor reads its extensions once, so they read `guiding` through
  // setGuiding instead of from props.
  const [{ extensions, setGuiding }] = useState(() =>
    typeAlongExtensions(target, onPasteBlocked, guiding),
  );
  useEffect(() => setGuiding(guiding), [setGuiding, guiding]);
  return <CodeEditorClient {...props} extensions={extensions} />;
}
