"use client";

import clsx from "clsx";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useExerciseLesson } from "@/components/exercise/exercise-lesson";
import { recordQuizAnswer } from "@/lib/quiz/actions";
import { fetchLatestAnswer } from "@/lib/quiz/client";
import { confirmReader } from "@/lib/profile/reader";

export type QuestionCardProps = {
  /** The question's id in its lesson; answers are saved under it. */
  id: string;
  /** answerKeyHash of this question, computed on the server. */
  keyHash: string;
  prompt: ReactNode;
  options: { content: ReactNode; correct: boolean }[];
  /** Checkboxes ("select all that apply") instead of radio buttons. */
  multiple: boolean;
  explanation?: ReactNode;
};

const MARKS = {
  correct: {
    box: "border-success bg-success-soft",
    text: "text-success",
    symbol: "✓",
    label: "Correct answer",
  },
  incorrect: {
    box: "border-danger bg-danger-soft",
    text: "text-danger",
    symbol: "✗",
    label: "Incorrect answer",
  },
};

/** One interactive quiz question. Author quizzes with <Question> instead. */
export function QuestionCard({
  id: questionId,
  keyHash,
  prompt,
  options,
  multiple,
  explanation,
}: QuestionCardProps) {
  const id = useId();
  const promptId = `${id}-prompt`;
  const [selected, setSelected] = useState<ReadonlySet<number>>(
    () => new Set(),
  );
  const [checked, setChecked] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const canCheck = selected.size > 0;
  const lesson = useExerciseLesson();
  // Once the reader picks an option, a saved answer arriving late is ignored.
  const touched = useRef(false);
  const saves = useRef(0);

  // Show a signed-in reader their latest answer, checked, as they left it.
  const trackSlug = lesson?.track;
  const moduleSlug = lesson?.module;
  const lessonSlug = lesson?.lesson;
  useEffect(() => {
    if (!trackSlug || !moduleSlug || !lessonSlug) return;
    let current = true;
    const where = { track: trackSlug, module: moduleSlug, lesson: lessonSlug };
    fetchLatestAnswer(where, questionId, keyHash).then(
      (saved) => {
        if (!current || !saved || touched.current) return;
        setSelected(new Set(saved));
        setChecked(true);
      },
      (error: unknown) => console.error("Couldn't load a saved answer:", error),
    );
    return () => {
      current = false;
    };
  }, [trackSlug, moduleSlug, lessonSlug, questionId, keyHash]);

  /** Saves a checked answer for a signed-in reader; signed out, does nothing. */
  async function save(answer: number[]) {
    if (!lesson) return;
    const save = ++saves.current;
    const setError = (error?: string) => {
      if (save === saves.current) setSaveError(error);
    };
    setError();
    try {
      if (!(await confirmReader())) return;
      const result = await recordQuizAnswer({
        ...lesson,
        questionId,
        selected: answer,
        keyHash,
      });
      setError(result.saved ? undefined : result.error);
    } catch {
      // Offline, or a deploy retired the server action this tab calls.
      setError(
        "Couldn't save this answer. If it keeps happening, refresh the page.",
      );
    }
  }

  function toggle(index: number) {
    // Once checked, the answer is locked until "Reset". The inputs stay
    // enabled (aria-disabled) so they keep focus.
    if (checked) return;
    touched.current = true;
    setSelected((prev) => {
      if (!multiple) return new Set([index]);
      const next = new Set(prev);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  }

  // One submit button that checks, then resets. Swapping a submit button for
  // a separate "Reset" button mid-click can resubmit the form.
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checked) {
      setChecked(false);
      setSelected(new Set());
      // A save still in flight no longer shows its outcome.
      saves.current++;
      setSaveError(undefined);
    } else if (canCheck) {
      setChecked(true);
      void save([...selected].sort((a, b) => a - b));
    }
  }

  const isCorrect = options.every(
    (option, i) => option.correct === selected.has(i),
  );
  const result = isCorrect
    ? { mark: MARKS.correct, message: "Correct!" }
    : { mark: MARKS.incorrect, message: "Not quite." };

  return (
    <form onSubmit={handleSubmit}>
      {/* A labelled div, not a <legend>: MDX prompts can hold paragraphs. */}
      <fieldset aria-labelledby={promptId}>
        <div id={promptId} className="font-medium">
          {prompt}
          {multiple && (
            <p className="mt-1 text-sm font-normal text-muted">
              Select all that apply.
            </p>
          )}
        </div>
        <div className="mt-4 flex flex-col gap-2">
          {options.map((option, i) => {
            const isSelected = selected.has(i);
            const mark = !checked
              ? null
              : option.correct
                ? MARKS.correct
                : isSelected
                  ? MARKS.incorrect
                  : null;
            return (
              <label
                key={i}
                className={clsx(
                  "flex items-start gap-3 rounded-lg border px-4 py-3 transition-colors",
                  mark?.box ??
                    "border-border has-checked:border-accent has-checked:bg-accent-soft",
                  !checked && "cursor-pointer hover:border-accent",
                )}
              >
                <input
                  type={multiple ? "checkbox" : "radio"}
                  name={id}
                  checked={isSelected}
                  aria-disabled={checked}
                  onChange={() => toggle(i)}
                  className="mt-1 accent-accent"
                />
                <span className="flex-1">{option.content}</span>
                {mark && (
                  <span className={mark.text}>
                    <span aria-hidden>{mark.symbol}</span>
                    <span className="sr-only">{mark.label}</span>
                  </span>
                )}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div aria-live="polite">
        {checked && (
          <div
            className={`mt-4 rounded-lg border-l-4 px-4 py-3 ${result.mark.box}`}
          >
            <p className="font-medium">{result.message}</p>
            {explanation != null && <div className="mt-1">{explanation}</div>}
          </div>
        )}
        {saveError && <p className="mt-2 text-sm text-muted">{saveError}</p>}
      </div>

      {/* aria-disabled, not disabled, so focus stays on the button after a reset. */}
      <button
        type="submit"
        aria-disabled={!checked && !canCheck}
        className="mt-4 inline-flex h-10 items-center rounded-lg bg-accent px-4 font-medium text-accent-foreground transition-opacity hover:opacity-90 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
      >
        {checked ? "Reset" : "Check answer"}
      </button>
    </form>
  );
}
