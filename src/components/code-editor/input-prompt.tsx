"use client";

import { useCallback, useId, useRef, useState } from "react";

type InputPromptProps = {
  /** What the program printed before asking, e.g. "What's your name? ". */
  prompt: string;
  onSubmit: (value: string) => void;
};

/** The inline line for Python's input() and JavaScript's prompt(): the prompt, then a field the reader types the answer into. */
export function InputPrompt({ prompt, onSubmit }: InputPromptProps) {
  const [value, setValue] = useState("");
  // Unique, so a page with several editors keeps each label on its own field.
  const id = useId();
  return (
    <form
      className="flex min-h-lh flex-wrap items-baseline"
      onSubmit={(event) => {
        event.preventDefault();
        // The same field is reused for the program's next input().
        setValue("");
        onSubmit(value);
      }}
    >
      <label htmlFor={id} className="whitespace-pre-wrap">
        {prompt}
      </label>
      <input
        id={id}
        // The program is paused until the reader answers, so take focus.
        autoFocus
        autoComplete="off"
        spellCheck={false}
        aria-label={prompt.trim() ? undefined : "Program input"}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        // A minimum width keeps the field visible after a long prompt.
        className="min-w-24 flex-1 bg-transparent font-mono outline-none"
      />
    </form>
  );
}

/**
 * Bridges RunOptions.onInput to an InputPrompt: pass `onInput` to the runner,
 * and render `<InputPrompt {...pending} />` in ConsolePanel while `pending` is set.
 */
export function usePendingInput() {
  const [pending, setPending] = useState<InputPromptProps>();
  /** The unanswered request; a stale prompt's submit must not answer a newer one. */
  const current = useRef<{ reject: (reason: Error) => void } | undefined>(
    undefined,
  );

  /** Drops an unanswered prompt, e.g. when the run times out or is cancelled. */
  const clear = useCallback(() => {
    current.current?.reject(new Error("No answer"));
    current.current = undefined;
    setPending(undefined);
  }, []);

  const onInput = useCallback(
    (prompt: string) => {
      clear();
      return new Promise<string>((resolve, reject) => {
        const request = { reject };
        current.current = request;
        setPending({
          prompt,
          onSubmit: (value) => {
            if (current.current !== request) return;
            current.current = undefined;
            setPending(undefined);
            resolve(value);
          },
        });
      });
    },
    [clear],
  );

  return { pending, onInput, clear };
}
