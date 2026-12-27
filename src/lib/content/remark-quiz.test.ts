import { createProcessor } from "@mdx-js/mdx";
import type { Root } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import remarkGfm from "remark-gfm";
import { describe, expect, it } from "vitest";
import { answerKeyHash } from "@/lib/quiz/key-hash";
import { readLessonItems } from "./lesson-plugins";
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

/** The answer keys remarkQuiz records, as the server reads them. */
const questions = async (source: string, path = "lesson") =>
  readLessonItems(source, path).questions;

const question = (id: string) =>
  [
    `<Question id="${id}">`,
    "  Which is 2?",
    "  <Option>`1`</Option>",
    "  <Option correct>`2`</Option>",
    "</Question>",
  ].join("\n");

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
  it("gives the page the same answer key the server grades with", async () => {
    const key = (await questions(QUESTION)).get("q")!;
    expect(keyHashes(QUESTION)).toEqual([key.hash]);
    expect(key.hash).toBe(
      answerKeyHash(
        ["<Option>`1`</Option>", "<Option correct>`2`</Option>"],
        [1],
      ),
    );
  });

  it("doesn't count options inside an explanation", async () => {
    expect((await questions(QUESTION)).get("q")).toMatchObject({
      options: 2,
      correct: [1],
    });
  });

  it("reads correct={true} and correct={false}, as <Question> does", async () => {
    const source = QUESTION.replace(
      "<Option>`1`</Option>",
      "<Option correct={false}>`1`</Option>",
    ).replace("<Option correct>`2`", "<Option correct={true}>`2`");
    expect((await questions(source)).get("q")).toMatchObject({ correct: [1] });
  });

  it("rejects a string value for `correct`, as <Question> does", async () => {
    const source = QUESTION.replace(
      "<Option correct>`2`",
      '<Option correct="true">`2`',
    );
    await expect(questions(source, "l.mdx")).rejects.toThrow(
      "l.mdx:1: <Option correct> takes no value.",
    );
  });
});

describe("remarkQuiz: file.data.questions", () => {
  it("records each question's options and correct answers, in order", async () => {
    const quizzes = await questions(
      [
        "# Lesson",
        '<Quiz title="Check">',
        '  <Question id="pick-one">',
        "    Which is 2?",
        "    <Option>`1`</Option>",
        "    <Option correct>`2`</Option>",
        "    <Option>`3`</Option>",
        "    <Explanation>Count.</Explanation>",
        "  </Question>",
        "",
        '  <Question id="pick-many">',
        "    Which are even?",
        "    <Option correct>`2`</Option>",
        "    <Option>`3`</Option>",
        "    <Option correct>`4`</Option>",
        "  </Question>",
        "</Quiz>",
      ].join("\n"),
    );
    expect([...quizzes.keys()]).toEqual(["pick-one", "pick-many"]);
    expect(quizzes.get("pick-one")).toMatchObject({ options: 3, correct: [1] });
    expect(quizzes.get("pick-many")).toMatchObject({
      options: 3,
      correct: [0, 2],
    });
  });

  it("rejects a question without an id, naming the file and line", async () => {
    const source = [
      "<Quiz>",
      "  <Question>",
      "    Which is 2?",
      "    <Option>`1`</Option>",
      "    <Option correct>`2`</Option>",
      "  </Question>",
      "</Quiz>",
    ].join("\n");
    await expect(questions(source, "content/lesson.mdx")).rejects.toThrow(
      "content/lesson.mdx:2: <Question> needs an `id`.",
    );
  });

  it("points at whichever question is missing its id", async () => {
    const source = [
      "# Numbers",
      "",
      "<Quiz>",
      '  <Question id="has-one">',
      "    Which is 2?",
      "    <Option>`1`</Option>",
      "    <Option correct>`2`</Option>",
      "  </Question>",
      "",
      "  <Question>",
      "    Which is 3?",
      "    <Option correct>`3`</Option>",
      "    <Option>`4`</Option>",
      "  </Question>",
      "</Quiz>",
    ].join("\n");
    await expect(questions(source, "content/numbers.mdx")).rejects.toThrow(
      "content/numbers.mdx:10: <Question> needs an `id`.",
    );
  });

  it("rejects an id that isn't a slug", async () => {
    await expect(questions(question("Pick One"), "l.mdx")).rejects.toThrow(
      'l.mdx:1: The question id "Pick One" must be lowercase letters and digits joined by single hyphens.',
    );
  });

  it("rejects two questions with the same id", async () => {
    const source = [question("same"), question("same")].join("\n\n");
    await expect(questions(source, "l.mdx")).rejects.toThrow(
      'l.mdx:7: Two questions in this lesson have the id "same".',
    );
  });

  it("is empty for a lesson without quizzes", async () => {
    expect((await questions("Just prose.")).size).toBe(0);
  });
});

describe("remarkQuiz checks", () => {
  const PROMPT = "  Which is 2?";
  const ONE = "  <Option>`1`</Option>";
  const TWO = "  <Option correct>`2`</Option>";
  const quiz = (...lines: string[]) =>
    ['<Question id="q">', ...lines, "</Question>"].join("\n");

  it.each([
    ["no prompt", quiz(ONE, TWO), "A <Question> needs a prompt."],
    [
      "a prompt only in an explanation",
      quiz(ONE, TWO, "  <Explanation>Why.</Explanation>"),
      "A <Question> needs a prompt.",
    ],
    [
      "only a comment as its prompt",
      quiz("  {/* TODO */}", ONE, TWO),
      "A <Question> needs a prompt.",
    ],
    [
      "only a comment on its own line as its prompt",
      quiz("", "{/* TODO */}", "", ONE, TWO),
      "A <Question> needs a prompt.",
    ],
    [
      "an option holding only a comment",
      quiz(PROMPT, TWO, "  <Option>{/* later */}</Option>"),
      "An <Option> needs content.",
    ],
    [
      "one option",
      quiz(PROMPT, TWO),
      "A <Question> needs at least two <Option>s.",
    ],
    [
      "an empty option",
      quiz(PROMPT, TWO, "  <Option> </Option>"),
      "An <Option> needs content.",
    ],
    [
      "no correct option",
      quiz(PROMPT, ONE, "  <Option>`3`</Option>"),
      "A <Question> needs at least one <Option correct>.",
    ],
    [
      "two explanations",
      quiz(
        PROMPT,
        ONE,
        TWO,
        "  <Explanation>a</Explanation>",
        "  <Explanation>b</Explanation>",
      ),
      "A <Question> can have only one <Explanation>.",
    ],
  ])(
    "rejects a question with %s, naming the file and line",
    async (_name, source, message) => {
      await expect(questions(`# Quiz\n\n${source}`, "l.mdx")).rejects.toThrow(
        `l.mdx:3: ${message}`,
      );
    },
  );

  it.each([
    ["on consecutive lines", quiz(PROMPT, ONE, TWO)],
    [
      "separated by blank lines",
      [
        '<Question id="q">',
        "",
        "Which is 2?",
        "",
        "<Option>`1`</Option>",
        "",
        "<Option correct>`2`</Option>",
        "",
        "</Question>",
      ].join("\n"),
    ],
    [
      "with rich content",
      quiz(
        "  Which is **2**?",
        "  <Option>*one*</Option>",
        "  <Option correct>`2`</Option>",
      ),
    ],
  ])("accepts a question with tags %s", async (_name, source) => {
    expect((await questions(source)).get("q")).toMatchObject({ options: 2 });
  });
});
