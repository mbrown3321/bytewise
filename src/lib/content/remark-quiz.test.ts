import { createProcessor } from "@mdx-js/mdx";
import type { Root } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import remarkGfm from "remark-gfm";
import { describe, expect, it } from "vitest";
import { answerKeyHash } from "@/lib/quiz/key-hash";
import { parseQuizzes } from "./quizzes";
import { remarkQuiz } from "./remark-quiz";

/** The keyHash attribute remarkQuiz gives each <Question>, in order. */
function keyHashes(source: string): unknown[] {
  let tree: Root | undefined;
  createProcessor({
    remarkPlugins: [
      remarkGfm,
      remarkQuiz,
      () => (root: Root) => {
        tree = root;
      },
    ],
  }).processSync(source);
  return tree!.children
    .filter((node) => node.type === "mdxJsxFlowElement")
    .map(
      (node) =>
        (node as MdxJsxFlowElement).attributes.find(
          (a) => a.type === "mdxJsxAttribute" && a.name === "keyHash",
        )?.value,
    );
}

const QUESTION = [
  '<Question id="q">',
  "  Which is 2?",
  "  <Option>`1`</Option>",
  "  <Option correct>`2`</Option>",
  "  <Explanation>",
  "    Not <Option correct>this</Option>.",
  "  </Explanation>",
  "</Question>",
].join("\n");

describe("remarkQuiz", () => {
  it("gives the page the same answer key the server grades with", () => {
    const key = parseQuizzes(QUESTION).get("q")!;
    expect(keyHashes(QUESTION)).toEqual([key.hash]);
    expect(key.hash).toBe(
      answerKeyHash(
        ["<Option>`1`</Option>", "<Option correct>`2`</Option>"],
        [1],
      ),
    );
  });

  it("doesn't count options inside an explanation", () => {
    expect(parseQuizzes(QUESTION).get("q")).toMatchObject({
      options: 2,
      correct: [1],
    });
  });

  it("reads correct={true} and correct={false}, as <Question> does", () => {
    const source = QUESTION.replace(
      "<Option>`1`</Option>",
      "<Option correct={false}>`1`</Option>",
    ).replace("<Option correct>`2`", "<Option correct={true}>`2`");
    expect(parseQuizzes(source).get("q")).toMatchObject({ correct: [1] });
  });

  it("rejects a string value for `correct`, as <Question> does", () => {
    const source = QUESTION.replace(
      "<Option correct>`2`",
      '<Option correct="true">`2`',
    );
    expect(() => parseQuizzes(source, "l.mdx")).toThrow(
      "l.mdx:1: <Option correct> takes no value.",
    );
  });
});
