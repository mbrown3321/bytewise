import { describe, expect, it } from "vitest";
import { readLessonCode } from "./lesson-code";

const fence = (info: string, body: string) =>
  ["```" + info, body, "```"].join("\n");

const lesson = (...parts: string[]) => parts.join("\n\n");

describe("readLessonCode", () => {
  it("reads each example's code and per-language output", () => {
    const { examples } = readLessonCode(
      lesson(
        "# Lesson",
        "<CodeTabs>",
        fence("python", "print(True)"),
        fence("text python", "True"),
        fence("js", "console.log(true);"),
        fence("text js", "true"),
        "</CodeTabs>",
      ),
    );
    expect(examples).toEqual([
      {
        line: 3,
        code: { python: "print(True)", javascript: "console.log(true);" },
        expected: { python: "True", javascript: "true" },
      },
    ]);
  });

  it("uses a text fence right after the tabs as shared output", () => {
    const { examples } = readLessonCode(
      lesson(
        "<CodeTabs>",
        fence("python", "print(1)"),
        fence("js", "console.log(1);"),
        fence("text js", "1 (js)"),
        "</CodeTabs>",
        fence("text", "1"),
      ),
    );
    expect(examples[0].expected).toEqual({ python: "1", javascript: "1 (js)" });
  });

  it("uses a fence with no language after the tabs as shared output", () => {
    const { examples } = readLessonCode(
      lesson(
        "<CodeTabs>",
        fence("python", "print(1)"),
        fence("js", "console.log(1);"),
        "</CodeTabs>",
        fence("", "1"),
      ),
    );
    expect(examples[0].expected).toEqual({ python: "1", javascript: "1" });
  });

  it("leaves out output the lesson doesn't show", () => {
    const { examples } = readLessonCode(
      lesson(
        "<CodeTabs type>",
        fence("python", "x = 1"),
        fence("js", "let x = 1;"),
        "</CodeTabs>",
        "Some prose.",
        fence("text", "not output"),
        "<CodeTabs>",
        fence("python", "print(1)"),
        fence("js", "console.log(1);"),
        "</CodeTabs>",
        fence("sh", "node hello.js"),
      ),
    );
    expect(examples.map((example) => example.expected)).toEqual([{}, {}]);
  });

  it("reads exercises' starters and tests", () => {
    const { exercises } = readLessonCode(
      lesson(
        "Intro.",
        '<Exercise id="one">',
        "Write `f`.",
        fence("python starter", "def f(): pass"),
        fence("python test returns one", "assert_equal(f(), 1)"),
        fence("js starter", "function f() {}"),
        fence("js test returns one", "assertEqual(f(), 1);"),
        fence("js test is a number", "assert(typeof f() === 'number');"),
        "</Exercise>",
      ),
    );
    expect(exercises).toEqual([
      {
        id: "one",
        line: 3,
        starter: { python: "def f(): pass", javascript: "function f() {}" },
        tests: {
          python: [{ name: "returns one", code: "assert_equal(f(), 1)" }],
          javascript: [
            { name: "returns one", code: "assertEqual(f(), 1);" },
            { name: "is a number", code: "assert(typeof f() === 'number');" },
          ],
        },
        testsHash: {
          python: expect.any(String),
          javascript: expect.any(String),
        },
      },
    ]);
  });

  it("finds examples inside an exercise's prompt", () => {
    const { examples, exercises } = readLessonCode(
      lesson(
        '<Exercise id="one">',
        "For example:",
        "<CodeTabs>",
        fence("python", "print(1)"),
        fence("js", "console.log(1);"),
        "</CodeTabs>",
        fence("text", "1"),
        fence("python starter", "def f(): pass"),
        fence("python test returns one", "assert_equal(f(), 1)"),
        fence("js starter", "function f() {}"),
        fence("js test returns one", "assertEqual(f(), 1);"),
        "</Exercise>",
      ),
    );
    expect(exercises.map((exercise) => exercise.id)).toEqual(["one"]);
    expect(examples).toEqual([
      {
        line: 5,
        code: { python: "print(1)", javascript: "console.log(1);" },
        expected: { python: "1", javascript: "1" },
      },
    ]);
  });

  it("rejects lessons the page would reject, naming the file", () => {
    expect(() =>
      readLessonCode(fence("python", "print(1)"), "content/a.mdx"),
    ).toThrow(/^content\/a\.mdx:1: /);
  });
});
