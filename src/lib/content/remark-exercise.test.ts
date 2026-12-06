import { compile } from "@mdx-js/mdx";
import { describe, expect, it } from "vitest";
import { remarkCodeTabs } from "./remark-code-tabs";
import { remarkExercise } from "./remark-exercise";

const fence = (info: string, body = "x") =>
  ["```" + info, body, "```"].join("\n");

const BOTH = [
  fence("python starter", "def f(): pass"),
  fence("python test returns one", "assert_equal(f(), 1)"),
  fence("js starter", "function f() {}"),
  fence("js test returns one", "assertEqual(f(), 1);"),
];

const exercise = (parts: string[], open = '<Exercise id="ex">') =>
  [open, "", ...parts, "", "</Exercise>"].join("\n\n");

async function compileSource(source: string) {
  const file = await compile(
    { value: source, path: "content/test.mdx" },
    { remarkPlugins: [remarkExercise, remarkCodeTabs] },
  );
  return String(file);
}

describe("remarkExercise", () => {
  it("turns starter and test fences into markers with the raw code", async () => {
    const out = await compileSource(
      exercise(["Write `f`.", ...BOTH, "<Hint>Try 1.</Hint>"]),
    );
    expect(out).toContain("ExerciseCode");
    expect(out).toContain('code: "def f(): pass"');
    expect(out).toContain('name: "returns one"');
    expect(out).toContain('kind: "starter"');
    expect(out).toContain("Hint");
  });

  it("keeps neutral fences as part of the prompt", async () => {
    await expect(
      compileSource(exercise([fence("text", "1"), ...BOTH])),
    ).resolves.toBeDefined();
  });

  it("allows several exercises with different ids", async () => {
    const source = [
      exercise(BOTH),
      exercise(BOTH, '<Exercise id="ex-2">'),
    ].join("\n\n");
    await expect(compileSource(source)).resolves.toBeDefined();
  });

  it.each([
    ["no id", exercise(BOTH, "<Exercise>"), "needs an `id`"],
    ["a bad id", exercise(BOTH, '<Exercise id="Bad Id">'), "lowercase letters"],
    [
      "an expression id",
      exercise(BOTH, "<Exercise id={x}>"),
      "plain string `id`",
    ],
    ["lang", exercise(BOTH, '<Exercise id="ex" lang="js">'), "takes no `lang`"],
    [
      "an unknown attribute",
      exercise(BOTH, '<Exercise id="ex" title="t">'),
      "unknown attribute `title`",
    ],
    [
      "a duplicate id",
      [exercise(BOTH), exercise(BOTH)].join("\n\n"),
      'Two exercises in this lesson have the id "ex"',
    ],
    ["no Python starter", exercise(BOTH.slice(1)), "needs a Python starter"],
    [
      "no JavaScript test",
      exercise(BOTH.slice(0, 3)),
      "at least one JavaScript test",
    ],
    [
      "two starters",
      exercise([...BOTH, fence("py starter")]),
      "more than one Python starter",
    ],
    [
      "a duplicate test name",
      exercise([...BOTH, fence("js test returns one")]),
      'two JavaScript tests named "returns one"',
    ],
    [
      "an unnamed test",
      exercise([...BOTH, fence("python test")]),
      "Name the test",
    ],
    [
      "a long test name",
      exercise([...BOTH, fence("js test " + "x".repeat(101))]),
      "at most 100 characters",
    ],
    [
      "a JavaScript test with a syntax error",
      exercise([...BOTH, fence("js test broken", "assertEqual(f(), ")]),
      'The JavaScript test "broken" has a syntax error',
    ],
    [
      "a plain program fence",
      exercise([...BOTH, fence("python")]),
      "must be ```python starter or ```python test <name>",
    ],
    ["an inline exercise", 'Text <Exercise id="ex">x</Exercise>', "own lines"],
    [
      "a nested exercise",
      exercise([...BOTH, exercise(BOTH, '<Exercise id="inner">')]),
      "can't contain another",
    ],
    [
      "a hint nested in the prompt",
      exercise([...BOTH, "- <Hint>x</Hint>"]),
      "directly in its <Exercise>",
    ],
    [
      "a hint in a hint",
      exercise([...BOTH, "<Hint>\n\n<Hint>x</Hint>\n\n</Hint>"]),
      "directly in its <Exercise>",
    ],
    ["a stray hint", "<Hint>x</Hint>", "<Hint> belongs inside an <Exercise>"],
    [
      "a hand-written marker",
      '<ExerciseCode language="python" kind="starter" code="" />',
      "is internal",
    ],
  ])("rejects %s", async (_, source, message) => {
    await expect(compileSource(source)).rejects.toThrow(message);
  });

  it("reports the file and line", async () => {
    await expect(
      compileSource("\n\n" + exercise(BOTH, "<Exercise>")),
    ).rejects.toThrow("content/test.mdx:3:");
  });
});
