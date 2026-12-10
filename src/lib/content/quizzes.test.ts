import { describe, expect, it } from "vitest";
import { getLesson, getTracks } from "./loader";
import { getLessonQuizzes, isCorrect, parseQuizzes } from "./quizzes";

const question = (id: string) =>
  [
    `<Question id="${id}">`,
    "  Which is 2?",
    "  <Option>`1`</Option>",
    "  <Option correct>`2`</Option>",
    "</Question>",
  ].join("\n");

describe("parseQuizzes", () => {
  it("reads each question's options and correct answers, in order", () => {
    const quizzes = parseQuizzes(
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

  it("rejects a question without an id, naming the file and line", () => {
    const source = [
      "<Quiz>",
      "  <Question>",
      "    Which is 2?",
      "    <Option>`1`</Option>",
      "    <Option correct>`2`</Option>",
      "  </Question>",
      "</Quiz>",
    ].join("\n");
    expect(() => parseQuizzes(source, "content/lesson.mdx")).toThrow(
      "content/lesson.mdx:2: <Question> needs an `id`.",
    );
  });

  it("points at whichever question is missing its id", () => {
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
    expect(() => parseQuizzes(source, "content/numbers.mdx")).toThrow(
      "content/numbers.mdx:10: <Question> needs an `id`.",
    );
  });

  it("rejects an id that isn't a slug", () => {
    expect(() => parseQuizzes(question("Pick One"), "l.mdx")).toThrow(
      'l.mdx:1: The question id "Pick One" must be lowercase letters and digits joined by single hyphens.',
    );
  });

  it("rejects two questions with the same id", () => {
    const source = [question("same"), question("same")].join("\n\n");
    expect(() => parseQuizzes(source, "l.mdx")).toThrow(
      'l.mdx:7: Two questions in this lesson have the id "same".',
    );
  });

  it("is empty for a lesson without quizzes", () => {
    expect(parseQuizzes("Just prose.").size).toBe(0);
  });

  it("reads the quizzes of every curriculum lesson", () => {
    const lessons = getTracks().flatMap((track) =>
      track.modules.flatMap((mod) => mod.lessons),
    );
    for (const lesson of lessons) getLessonQuizzes(lesson);
    const lesson = getLesson(
      "foundations",
      "values-and-variables",
      "values-and-types",
    )!;
    expect(getLessonQuizzes(lesson).size).toBeGreaterThan(0);
  });
});

describe("isCorrect", () => {
  const key = { options: 3, correct: [0, 2], hash: "" };

  it("needs exactly the correct options, in any order", () => {
    expect(isCorrect(key, [2, 0])).toBe(true);
    expect(isCorrect(key, [0])).toBe(false);
    expect(isCorrect(key, [0, 1, 2])).toBe(false);
  });
});
