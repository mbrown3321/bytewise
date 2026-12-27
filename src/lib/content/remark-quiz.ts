import type { Nodes, Parent, Root } from "mdast";
import type { MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";
import type { VFile } from "vfile";
import { answerKeyHash } from "@/lib/quiz/key-hash";
import { SLUG_PATTERN } from "./schema";

/*
 * Quiz questions, as the server grades them. For each <Question> (see
 * src/components/quiz/quiz.tsx for the syntax) this checks it (an `id` that's
 * a slug and unique in the lesson, a prompt, at least two <Option>s with
 * content and one of them correct, at most one <Explanation>), reads its
 * answer key from the <Option>s, and passes the key's hash to <Question> as
 * `keyHash`. It records each key in `file.data.questions`, so the page and
 * the server can't disagree about a question's answers.
 */

/** What the server needs to grade a question. */
export type QuizAnswerKey = {
  /** How many options the question has. */
  options: number;
  /** Indexes of the correct options. */
  correct: number[];
  /** answerKeyHash of the options and correct indexes. */
  hash: string;
};

declare module "vfile" {
  interface DataMap {
    /** Each question's answer key by id, in document order. */
    // globalThis: inside this module, `Map` is vfile's source-map type.
    questions: globalThis.Map<string, QuizAnswerKey>;
  }
}

type Jsx = MdxJsxFlowElement | MdxJsxTextElement;

const attr = (el: Jsx, name: string) =>
  el.attributes.find((a) => a.type === "mdxJsxAttribute" && a.name === name);

const isJsx = (node: Nodes): node is Jsx =>
  node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement";

const isMarker = (node: Nodes) =>
  isJsx(node) && (node.name === "Option" || node.name === "Explanation");

const containsMarker = (node: Nodes): boolean =>
  "children" in node &&
  node.children.some((child) => isMarker(child) || containsMarker(child));

// An expression that renders nothing: empty, or only comments ({/* … */}).
const isEmptyExpression = (value: string) =>
  value.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "").trim() === "";

// Whether `node` has nothing to show: only whitespace text and empty
// expressions, if anything.
const isBlank = (node: Nodes): boolean =>
  node.type === "text"
    ? node.value.trim() === ""
    : node.type === "mdxFlowExpression" || node.type === "mdxTextExpression"
      ? isEmptyExpression(node.value)
      : "children" in node &&
        !isJsx(node) &&
        node.children.every((child) => isBlank(child));

// Whether `node` holds some of the question's prompt: anything but the
// <Option>s and <Explanation>, which <Question> lifts out of the paragraph
// MDX wraps them in when they're on consecutive lines. Keep this in step with
// `collect` in <Question> (src/components/quiz/quiz.tsx), which splits the
// rendered children the same way.
const hasPrompt = (node: Nodes): boolean =>
  !isMarker(node) &&
  (containsMarker(node)
    ? (node as Parent).children.some((child) => hasPrompt(child))
    : !isBlank(node));

// Every <name> element under `node`, flow or inline (options written on
// consecutive lines end up inline, inside a paragraph). Like <Question>, it
// doesn't look inside an <Explanation>.
function findAll(node: Nodes, name: string, found: Jsx[] = []): Jsx[] {
  if (isJsx(node) && node.name === name) {
    found.push(node);
  } else if (
    !(isJsx(node) && node.name === "Explanation") &&
    "children" in node
  ) {
    for (const child of node.children) findAll(child, name, found);
  }
  return found;
}

// Whether an <Option> is marked correct, the way <Question> reads it: a bare
// `correct`, or `correct={true}` / `correct={false}`.
function isCorrect(option: Jsx, fail: (reason: string) => never): boolean {
  const value = attr(option, "correct")?.value;
  if (value === undefined) return false;
  if (value === null) return true;
  if (typeof value !== "string") {
    const expression = value.value.trim();
    if (expression === "true" || expression === "false") {
      return expression === "true";
    }
  }
  return fail(
    '<Option correct> takes no value. Write `correct`, not `correct="true"`.',
  );
}

export function remarkQuiz() {
  return (tree: Root, file: VFile) => {
    const path = file.path ?? "lesson";
    const source = String(file.value);
    const questions = new Map<string, QuizAnswerKey>();

    for (const question of findAll(tree, "Question")) {
      const fail = (reason: string): never => {
        const line = question.position?.start.line;
        throw new Error(`${path}${line ? `:${line}` : ""}: ${reason}`);
      };
      const id = attr(question, "id")?.value;
      if (typeof id !== "string") fail("<Question> needs an `id`.");
      const slug = id as string;
      if (!SLUG_PATTERN.test(slug)) {
        fail(
          `The question id "${slug}" must be lowercase letters and digits joined by single hyphens.`,
        );
      }
      if (questions.has(slug)) {
        fail(`Two questions in this lesson have the id "${slug}".`);
      }

      if (!question.children.some((child) => hasPrompt(child))) {
        fail("A <Question> needs a prompt.");
      }
      const options = question.children.flatMap((child) =>
        findAll(child, "Option"),
      );
      if (options.length < 2) {
        fail("A <Question> needs at least two <Option>s.");
      }
      if (options.some((option) => option.children.every(isBlank))) {
        fail("An <Option> needs content.");
      }
      const correct = options.flatMap((option, i) =>
        isCorrect(option, fail) ? [i] : [],
      );
      if (correct.length === 0) {
        fail("A <Question> needs at least one <Option correct>.");
      }
      const explanations = question.children.flatMap((child) =>
        findAll(child, "Explanation"),
      );
      if (explanations.length > 1) {
        fail("A <Question> can have only one <Explanation>.");
      }
      const hash = answerKeyHash(
        options.map((option) =>
          source.slice(
            option.position?.start.offset,
            option.position?.end.offset,
          ),
        ),
        correct,
      );
      questions.set(slug, { options: options.length, correct, hash });
      question.attributes.push({
        type: "mdxJsxAttribute",
        name: "keyHash",
        value: hash,
      });
    }
    file.data.questions = questions;
  };
}
