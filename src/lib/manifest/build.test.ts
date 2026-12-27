import { describe, expect, it } from "vitest";
import {
  contentTree,
  curriculum,
  lesson,
  mod,
  track,
} from "@/lib/content/test-fixtures";
import { buildManifest, fromJson, toJson } from "./build";

const EXERCISE = [
  '<Exercise id="one">',
  "Write `f`.",
  "```python starter",
  "def f(): pass",
  "```",
  "```python test returns one",
  "assert_equal(f(), 1)",
  "```",
  "```js starter",
  "function f() {}",
  "```",
  "```js test returns one",
  "assertEqual(f(), 1);",
  "```",
  "</Exercise>",
].join("\n");

const QUIZ = [
  "<Quiz>",
  '<Question id="q">',
  "Pick one.",
  "<Option correct>Yes</Option>",
  "<Option>No</Option>",
  "</Question>",
  "</Quiz>",
].join("\n");

function fixture() {
  const content = contentTree({
    ...curriculum(
      track("t", [
        mod("m", [lesson("ex", "ex.mdx"), lesson("quiz", "quiz.mdx")]),
      ]),
    ),
    "ex.mdx": EXERCISE,
    "quiz.mdx": QUIZ,
  });
  const recipes = contentTree({
    "recipes.json": {
      categories: [
        {
          slug: "undo",
          title: "Undo",
          recipes: [
            {
              slug: "a",
              title: "A",
              summary: "A recipe.",
              safety: "safe",
              file: "a.mdx",
              lessons: ["t/m/ex"],
            },
          ],
        },
      ],
    },
    "a.mdx": "Do the thing.",
  });
  return buildManifest(content, recipes);
}

describe("buildManifest", () => {
  it("holds the tracks, the recipes, and each lesson's items by id", () => {
    const manifest = fixture();
    expect(manifest.tracks[0].modules[0].lessons.map((l) => l.id)).toEqual([
      "ex",
      "quiz",
    ]);
    expect(manifest.categories[0].recipes[0].slug).toBe("a");
    expect([...manifest.items.keys()]).toEqual(["ex", "quiz"]);
    expect([...manifest.items.get("ex")!.exercises.keys()]).toEqual(["one"]);
    expect(manifest.items.get("quiz")!.questions.get("q")?.correct).toEqual([
      0,
    ]);
  });

  it("fails on invalid content, naming the file", () => {
    const content = contentTree({
      ...curriculum(track("t", [mod("m", [lesson("l", "l.mdx")])])),
      "l.mdx": "```python\nprint(1)\n```",
    });
    expect(() => buildManifest(content, contentTree({}))).toThrow(
      /recipes\.json: not found/,
    );
    const recipes = contentTree({ "recipes.json": { categories: [] } });
    expect(() => buildManifest(content, recipes)).toThrow(/content\/l\.mdx/);
  });
});

describe("toJson and fromJson", () => {
  it("round-trip the manifest through JSON", () => {
    const manifest = fixture();
    const json = JSON.parse(JSON.stringify(toJson(manifest)));
    expect(fromJson(json)).toEqual(manifest);
  });

  it("freeze the shared tracks and categories", () => {
    const { tracks, categories } = fromJson(toJson(fixture()));
    expect(() => tracks.pop()).toThrow(TypeError);
    expect(() => tracks[0].modules[0].lessons.pop()).toThrow(TypeError);
    expect(() => categories[0].recipes.pop()).toThrow(TypeError);
  });
});
