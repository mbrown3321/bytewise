import type { Nodes, Root } from "mdast";
import type { MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";
import type { VFile } from "vfile";
import { answerKeyHash } from "@/lib/quiz/key-hash";
import { SLUG_PATTERN } from "./schema";

/*
 * Quiz questions, as the server grades them. For each <Question> (see
 * src/components/quiz/quiz.tsx for the syntax) this checks its `id` (present,
 * a slug, unique in the lesson), reads its answer key from the <Option>s, and
 * passes the key's hash to <Question> as `keyHash`. parseQuizzes runs it too,
 * so the page and the server can't disagree about a question's answers.
 * Other checks (prompt, option content) happen when <Question> renders.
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
    quizzes: globalThis.Map<string, QuizAnswerKey>;
  }
}

type Jsx = MdxJsxFlowElement | MdxJsxTextElement;

const attr = (el: Jsx, name: string) =>
  el.attributes.find((a) => a.type === "mdxJsxAttribute" && a.name === name);

const isJsx = (node: Nodes): node is Jsx =>
  node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement";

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
    const quizzes = new Map<string, QuizAnswerKey>();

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
      if (quizzes.has(slug)) {
        fail(`Two questions in this lesson have the id "${slug}".`);
      }

      const options = question.children.flatMap((child) =>
        findAll(child, "Option"),
      );
      const correct = options.flatMap((option, i) =>
        isCorrect(option, fail) ? [i] : [],
      );
      const source = String(file.value);
      const hash = answerKeyHash(
        options.map((option) =>
          source.slice(
            option.position?.start.offset,
            option.position?.end.offset,
          ),
        ),
        correct,
      );
      quizzes.set(slug, { options: options.length, correct, hash });
      question.attributes.push({
        type: "mdxJsxAttribute",
        name: "keyHash",
        value: hash,
      });
    }
    file.data.quizzes = quizzes;
  };
}
