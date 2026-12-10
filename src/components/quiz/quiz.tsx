/*
 * Quiz components for lesson MDX.
 *
 *   <Quiz title="Check your understanding">
 *     <Question id="const-binding">
 *       Which keyword declares a binding that can't be reassigned?
 *       <Option>`let`</Option>
 *       <Option correct>`const`</Option>
 *       <Option>`var`</Option>
 *       <Explanation>`const` blocks reassignment, not mutation.</Explanation>
 *     </Question>
 *
 *     <Question id="falsy-values">
 *       Which values are falsy in JavaScript?
 *       <Option correct>`0`</Option>
 *       <Option correct>`""`</Option>
 *       <Option>`"0"`</Option>
 *     </Question>
 *   </Quiz>
 *
 * - Every <Question> needs an `id`: a slug, unique in the lesson. Signed-in
 *   readers' answers are saved under it (and earn XP when correct), so
 *   renaming one loses earlier answers. remarkQuiz checks ids and works out
 *   each question's answer key, for the page and the server alike.
 * - Everything in a <Question> other than <Option> and <Explanation> is the
 *   question's prompt. Tags may sit on consecutive lines (as above) or be
 *   separated by blank lines; both forms work.
 * - Mark right answers with a bare `correct`, not `correct="true"`.
 * - A question with one correct option is multiple choice (radio buttons).
 *   One with several is multiple select (checkboxes, "Select all that
 *   apply"). Add `multiple` to make a question with one correct option
 *   multiple select anyway.
 * - <Explanation> is optional and shown once the reader checks an answer.
 * - `title` names the quiz for screen readers (default "Quiz").
 * - Invalid quizzes (no id, no prompt, fewer than two options, an empty option, no
 *   correct option, two explanations) throw when rendered, which fails the
 *   build for prerendered lessons.
 *
 * These are not Client Components: <Question> reads its children on the
 * server and hands plain props to the interactive QuestionCard.
 */
import {
  Children,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { QuestionCard, type QuestionCardProps } from "./question-card";

export function Quiz({
  title = "Quiz",
  children,
}: {
  /** Accessible name for the quiz; give each quiz on a page its own. */
  title?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="not-prose my-8 flex flex-col gap-6 rounded-xl border border-border bg-surface p-6"
    >
      {children}
    </section>
  );
}

type OptionProps = { correct?: boolean; children: ReactNode };

// Markers that <Question> reads; they never render themselves.
export const Option: (props: OptionProps) => never = () => {
  throw new Error("<Option> must be inside a <Question>.");
};

export const Explanation: (props: { children: ReactNode }) => never = () => {
  throw new Error("<Explanation> must be inside a <Question>.");
};

type Element = ReactElement<{ children?: ReactNode }>;

const isMarker = (node: ReactNode): node is Element =>
  isValidElement(node) && (node.type === Option || node.type === Explanation);

const isBlank = (node: ReactNode) =>
  Children.toArray(node).every(
    (child) => typeof child === "string" && child.trim() === "",
  );

// Whether `node` has an <Option> or <Explanation> somewhere inside it.
const containsMarker = (node: ReactNode): boolean =>
  Children.toArray(node).some(
    (child) =>
      isMarker(child) ||
      (isValidElement<{ children?: ReactNode }>(child) &&
        containsMarker(child.props.children)),
  );

export function Question({
  id,
  keyHash,
  multiple,
  children,
}: {
  /** Saved answers are keyed by it; see the comment at the top. */
  id?: string;
  /** The answer key's hash, added by remarkQuiz; lessons never write it. */
  keyHash?: string;
  multiple?: boolean;
  children: ReactNode;
}) {
  if (!id) {
    throw new Error("<Question> needs an `id`.");
  }
  if (!keyHash) {
    throw new Error("<Question> needs a `keyHash`; remarkQuiz adds it.");
  }
  const prompt: ReactNode[] = [];
  const options: QuestionCardProps["options"] = [];
  let explanation: ReactNode;
  let hasExplanation = false;

  // MDX wraps tags written on consecutive lines in one paragraph with the
  // prompt (<p>Prompt <Option>…</Option> <Option>…</Option></p>), so lift
  // markers out of any element that contains them.
  function collect(nodes: ReactNode) {
    for (const child of Children.toArray(nodes)) {
      if (isMarker(child) && child.type === Option) {
        const { correct, children: content } = child.props as OptionProps;
        if (correct !== undefined && typeof correct !== "boolean") {
          throw new Error(
            '<Option correct> takes no value. Write `correct`, not `correct="true"`.',
          );
        }
        if (isBlank(content)) {
          throw new Error("An <Option> needs content.");
        }
        options.push({ content, correct: correct === true });
      } else if (isMarker(child)) {
        if (hasExplanation) {
          throw new Error("A <Question> can have only one <Explanation>.");
        }
        hasExplanation = true;
        explanation = child.props.children;
      } else if (
        isValidElement<{ children?: ReactNode }>(child) &&
        containsMarker(child.props.children)
      ) {
        collect(child.props.children);
      } else if (!isBlank(child)) {
        prompt.push(child);
      }
    }
  }
  collect(children);

  if (prompt.length === 0) {
    throw new Error("A <Question> needs a prompt.");
  }
  if (options.length < 2) {
    throw new Error("A <Question> needs at least two <Option>s.");
  }
  const correctCount = options.filter((option) => option.correct).length;
  if (correctCount === 0) {
    throw new Error("A <Question> needs at least one <Option correct>.");
  }

  return (
    <QuestionCard
      id={id}
      keyHash={keyHash}
      // Lifted nodes come from different child arrays, so their keys can clash.
      prompt={prompt.map((node, i) => (
        <Fragment key={i}>{node}</Fragment>
      ))}
      options={options}
      multiple={multiple === true || correctCount > 1}
      explanation={explanation}
    />
  );
}
