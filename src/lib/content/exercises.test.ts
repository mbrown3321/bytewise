import { describe, expect, it } from "vitest";
import { getLessonExercises, parseExercises, testsHash } from "./exercises";
import { getLesson } from "./loader";

const fence = (info: string, body: string) =>
  ["```" + info, body, "```"].join("\n");

const exercise = (id: string, test = "assert_equal(f(), 1)") =>
  [
    `<Exercise id="${id}">`,
    "Write `f`.",
    fence("python starter", "def f(): pass"),
    fence("python test returns one", test),
    fence("js starter", "function f() {}"),
    fence("js test returns one", "assertEqual(f(), 1);"),
    fence("js test is a number", "assert(typeof f() === 'number');"),
    "<Hint>Return 1.</Hint>",
    "</Exercise>",
  ].join("\n\n");

describe("parseExercises", () => {
  it("reads each exercise's hidden tests per language, in order", () => {
    const exercises = parseExercises(
      ["# Lesson", exercise("first"), exercise("second")].join("\n\n"),
    );
    expect([...exercises.keys()]).toEqual(["first", "second"]);
    expect(exercises.get("first")).toEqual({
      python: [{ name: "returns one", code: "assert_equal(f(), 1)" }],
      javascript: [
        { name: "returns one", code: "assertEqual(f(), 1);" },
        { name: "is a number", code: "assert(typeof f() === 'number');" },
      ],
    });
  });

  it("is empty for a lesson without exercises", () => {
    expect(parseExercises("Just prose.").size).toBe(0);
  });

  it("rejects exercises the page would reject", () => {
    expect(() => parseExercises('<Exercise id="Bad">\n\n</Exercise>')).toThrow(
      "lowercase letters",
    );
  });

  it("reads the exercises of curriculum lessons", () => {
    const lesson = getLesson(
      "cs-for-working-devs",
      "big-o",
      "big-o-in-everyday-code",
    )!;
    const tests = getLessonExercises(lesson).get("first-duplicate");
    expect(tests?.python.map((t) => t.name)).toContain("no duplicates");
    expect(tests?.javascript.length).toBe(tests?.python.length);
  });
});

describe("testsHash", () => {
  it("is a SHA-256 hex digest that changes with the tests", () => {
    const tests = parseExercises(exercise("ex")).get("ex")!;
    const changed = parseExercises(exercise("ex", "assert f() == 1")).get(
      "ex",
    )!;
    expect(testsHash(tests.python)).toMatch(/^[0-9a-f]{64}$/);
    expect(testsHash(tests.python)).toBe(testsHash([...tests.python]));
    expect(testsHash(tests.python)).not.toBe(testsHash(changed.python));
    expect(testsHash(tests.python)).not.toBe(testsHash(tests.javascript));
  });
});
