import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { compileLesson } from "@/lib/content/mdx";
import { loadTracks } from "@/lib/content/loader";
import {
  contentTree,
  curriculum,
  lesson,
  mod,
  track,
} from "@/lib/content/test-fixtures";
import {
  findRecipe,
  loadCategories,
  readRecipeSource,
  recipeLinks,
  RECIPES_ROOT,
} from "./loader";

type Overrides = Record<string, unknown>;

const recipe = (slug: string, overrides: Overrides = {}) => ({
  slug,
  title: `Recipe ${slug}`,
  summary: "A recipe.",
  safety: "safe",
  file: `${slug}.mdx`,
  ...overrides,
});

const category = (slug: string, recipes: object[] = []) => ({
  slug,
  title: `Category ${slug}`,
  recipes,
});

/** A recipes folder with recipes.json and a body for each recipe's file. */
function recipesTree(categories: object[], extra: Record<string, string> = {}) {
  const files: Record<string, string | object> = {
    "recipes.json": { categories },
  };
  for (const c of categories as { recipes: { file?: unknown }[] }[]) {
    for (const r of c.recipes) {
      if (typeof r.file === "string") files[r.file] = "Do the thing.";
    }
  }
  return contentTree({ ...files, ...extra });
}

/** The recipes in `root`, with lesson links checked against `contentRoot`. */
const load = (root: string, contentRoot?: string) =>
  loadCategories(contentRoot ? loadTracks(contentRoot) : [], root);

function expectError(root: string, pattern: RegExp, contentRoot?: string) {
  expect(() => load(root, contentRoot)).toThrow(pattern);
}

describe("loadCategories", () => {
  it("keeps the order from recipes.json and tags each recipe with its category", () => {
    const root = recipesTree([
      category("undo", [recipe("b"), recipe("a")]),
      category("branches", [recipe("c")]),
    ]);
    const categories = load(root);

    expect(categories.map((c) => c.slug)).toEqual(["undo", "branches"]);
    expect(categories[0].recipes.map((r) => r.slug)).toEqual(["b", "a"]);
    expect(categories[1].recipes[0]).toMatchObject({
      slug: "c",
      categorySlug: "branches",
      lessons: [],
      related: [],
    });
  });

  it("rejects a missing recipes.json", () => {
    expectError(contentTree({}), /recipes\.json: not found/);
  });

  it("rejects unknown keys and safety levels", () => {
    expectError(
      recipesTree([category("undo", [recipe("a", { danger: true })])]),
      /invalid fields[\s\S]*danger/,
    );
    expectError(
      recipesTree([category("undo", [recipe("a", { safety: "risky" })])]),
      /invalid fields[\s\S]*safety/,
    );
  });

  it("rejects duplicate category slugs", () => {
    expectError(
      recipesTree([category("undo"), category("undo")]),
      /duplicate category slug "undo"/,
    );
  });

  it("rejects a recipe slug used in two categories, since URLs share one namespace", () => {
    expectError(
      recipesTree([
        category("undo", [recipe("a")]),
        category("branches", [recipe("a", { file: "other.mdx" })]),
      ]),
      /duplicate recipe slug "a"/,
    );
  });

  describe("related recipes", () => {
    it("accepts recipes in other categories", () => {
      const root = recipesTree([
        category("undo", [recipe("a", { related: ["b"] })]),
        category("branches", [recipe("b")]),
      ]);
      expect(findRecipe(load(root), "a")?.related).toEqual(["b"]);
    });

    it("rejects a recipe that doesn't exist", () => {
      expectError(
        recipesTree([category("undo", [recipe("a", { related: ["nope"] })])]),
        /recipe "a" is related to "nope", which doesn't exist/,
      );
    });

    it("rejects the recipe itself", () => {
      expectError(
        recipesTree([category("undo", [recipe("a", { related: ["a"] })])]),
        /recipe "a" lists itself as related/,
      );
    });

    it("rejects the same recipe twice", () => {
      expectError(
        recipesTree([
          category("undo", [recipe("a", { related: ["b", "b"] }), recipe("b")]),
        ]),
        /recipe "a" lists "b" twice/,
      );
    });
  });

  describe("lesson links", () => {
    const content = () =>
      contentTree({
        ...curriculum(track("t", [mod("m", [lesson("l", "l.mdx")])])),
        "l.mdx": "A lesson.",
      });

    it("accepts a lesson in the curriculum", () => {
      const root = recipesTree([
        category("undo", [recipe("a", { lessons: ["t/m/l"] })]),
      ]);
      expect(findRecipe(load(root, content()), "a")?.lessons).toEqual([
        "t/m/l",
      ]);
    });

    it("rejects a lesson that isn't in the curriculum", () => {
      expectError(
        recipesTree([category("undo", [recipe("a", { lessons: ["t/m/x"] })])]),
        /recipe "a" links to lesson "t\/m\/x", which isn't in the curriculum/,
        content(),
      );
    });

    it("rejects the same lesson twice", () => {
      expectError(
        recipesTree([
          category("undo", [recipe("a", { lessons: ["t/m/l", "t/m/l"] })]),
        ]),
        /recipe "a" lists lesson "t\/m\/l" twice/,
        content(),
      );
    });

    it("rejects a link that isn't three slugs", () => {
      expectError(
        recipesTree([category("undo", [recipe("a", { lessons: ["t/m"] })])]),
        /track\/module\/lesson/,
      );
    });
  });

  describe("recipe files", () => {
    it("rejects a file that doesn't exist", () => {
      const root = recipesTree([category("undo", [recipe("a")])]);
      fs.rmSync(path.join(root, "a.mdx"));
      expectError(root, /recipe "a" points to a\.mdx, which doesn't exist/);
    });

    it("rejects two recipes sharing a file", () => {
      expectError(
        recipesTree([
          category("undo", [recipe("a"), recipe("b", { file: "./a.mdx" })]),
        ]),
        /recipes "a" and "b" both use a\.mdx/,
      );
    });

    it("rejects an .mdx file no recipe uses", () => {
      expectError(
        recipesTree([category("undo", [recipe("a")])], {
          "drafts/b.mdx": "Unused.",
        }),
        /drafts\/b\.mdx: not used by any recipe in recipes\.json/,
      );
    });

    it("ignores hidden folders", () => {
      const root = recipesTree([category("undo", [recipe("a")])], {
        ".drafts/b.mdx": "Hidden.",
      });
      expect(() => load(root)).not.toThrow();
    });

    it("rejects paths outside the recipes folder", () => {
      expectError(
        recipesTree([category("undo", [recipe("a", { file: "../a.mdx" })])]),
        /must be a path inside recipes\//,
      );
    });

    it("rejects frontmatter", () => {
      expectError(
        recipesTree([category("undo", [recipe("a")])], {
          "a.mdx": "---\ntitle: A\n---\nBody.",
        }),
        /remove the frontmatter; recipe metadata belongs in recipes\.json/,
      );
    });
  });
});

describe("the real recipes folder", () => {
  const categories = () => loadCategories(loadTracks());
  const recipes = () => categories().flatMap((c) => c.recipes);

  it("is valid", () => {
    expect(recipes().length).toBeGreaterThan(0);
  });

  it("finds a recipe by slug", () => {
    const all = categories();
    const first = all[0].recipes[0];
    expect(findRecipe(all, first.slug)).toBe(first);
    expect(findRecipe(all, "not-a-recipe")).toBeUndefined();
  });

  // Recipes are shell commands: compiling them through the lesson pipeline
  // rejects program-language fences and other invalid MDX.
  it("compiles every recipe body", async () => {
    for (const r of recipes()) {
      const file = path.join("recipes", r.file);
      const { Content } = await compileLesson(
        readRecipeSource(r, RECIPES_ROOT),
        file,
      );
      expect(Content, file).toBeTypeOf("function");
    }
  });
});

describe("recipeLinks", () => {
  it("resolves a recipe's lessons and related recipes", () => {
    const content = contentTree({
      ...curriculum(track("t", [mod("m", [lesson("l", "l.mdx")])])),
      "l.mdx": "A lesson.",
    });
    const root = recipesTree([
      category("undo", [
        recipe("a", { lessons: ["t/m/l"], related: ["b"] }),
        recipe("b"),
      ]),
    ]);
    const tracks = loadTracks(content);
    const categories = loadCategories(tracks, root);
    const links = recipeLinks(findRecipe(categories, "a")!, categories, tracks);
    expect(links.lessons.map((l) => l.slug)).toEqual(["l"]);
    expect(links.related.map((r) => r.slug)).toEqual(["b"]);
  });
});
