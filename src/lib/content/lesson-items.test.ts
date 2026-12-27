import { describe, expect, it } from "vitest";
import { testsHash } from "@/lib/exercise/tests-hash";
import { getLessonItems } from "./lesson-items";
import { getLesson, getTracks } from "./loader";
import { readLessonItems } from "./lesson-plugins";
import { compileLesson } from "./mdx";

const fence = (info: string, body: string) =>
  ["```" + info, body, "```"].join("\n");

const exercise = (id: string) =>
  [
    `<Exercise id="${id}">`,
    "Write `f`.",
    fence("python starter", "def f(): pass"),
    fence("python test returns one", "assert_equal(f(), 1)"),
    fence("js starter", "function f() {}"),
    fence("js test returns one", "assertEqual(f(), 1);"),
    fence("js test is a number", "assert(typeof f() === 'number');"),
    "<Hint>Return 1.</Hint>",
    "</Exercise>",
  ].join("\n\n");

const QUESTION = [
  '<Question id="pick">',
  "  Which is 2?",
  "  <Option>`1`</Option>",
  "  <Option correct>`2`</Option>",
  "</Question>",
].join("\n");

const items = (source: string) => readLessonItems(source, "lesson");

describe("readLessonItems", () => {
  it("has each exercise's code, tests and their hash, in order", () => {
    const { exercises } = items(
      ["# Lesson", exercise("first"), exercise("second")].join("\n\n"),
    );
    expect([...exercises.keys()]).toEqual(["first", "second"]);
    const tests = {
      python: [{ name: "returns one", code: "assert_equal(f(), 1)" }],
      javascript: [
        { name: "returns one", code: "assertEqual(f(), 1);" },
        { name: "is a number", code: "assert(typeof f() === 'number');" },
      ],
    };
    expect(exercises.get("first")).toEqual({
      line: 3,
      starter: { python: "def f(): pass", javascript: "function f() {}" },
      tests,
      testsHash: {
        python: testsHash(tests.python),
        javascript: testsHash(tests.javascript),
      },
    });
  });

  it("has the exercises and questions from the same pass", () => {
    const { exercises, questions } = items(
      [exercise("ex"), QUESTION].join("\n\n"),
    );
    expect([...exercises.keys()]).toEqual(["ex"]);
    expect(questions.get("pick")).toMatchObject({ options: 2, correct: [1] });
  });

  it("is empty for a lesson with neither", () => {
    const { exercises, questions } = items("Just prose.");
    expect(exercises.size).toBe(0);
    expect(questions.size).toBe(0);
  });

  it("rejects exercises the page would reject", () => {
    expect(() => items('<Exercise id="Bad">\n\n</Exercise>')).toThrow(
      "lowercase letters",
    );
  });

  it("matches the items of the page's compile", async () => {
    const source = [exercise("ex"), QUESTION].join("\n\n");
    expect((await compileLesson(source, "lesson")).items).toEqual(
      items(source),
    );
  });
});

describe("getLessonItems", () => {
  it("reads every curriculum lesson", () => {
    const lessons = getTracks().flatMap((track) =>
      track.modules.flatMap((mod) => mod.lessons),
    );
    for (const lesson of lessons) getLessonItems(lesson);
  });

  it("reads a lesson's exercises and questions", () => {
    const { exercises } = getLessonItems(
      getLesson("cs-for-working-devs", "big-o", "big-o-in-everyday-code")!,
    );
    const tests = exercises.get("first-duplicate")?.tests;
    expect(tests?.python.map((t) => t.name)).toContain("no duplicates");
    expect(tests?.javascript.length).toBe(tests?.python.length);

    const { questions } = getLessonItems(
      getLesson("foundations", "values-and-variables", "values-and-types")!,
    );
    expect(questions.size).toBeGreaterThan(0);
  });
});
