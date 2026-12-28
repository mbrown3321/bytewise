import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CONTENT_ROOT, loadTracks } from "@/lib/content/loader";
import { loadCategories } from "@/lib/recipes/loader";
import { allLessons } from "./build";
import * as manifest from "./index";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("the generated manifest", () => {
  // npm test regenerates it first (pretest), so this fails only if the
  // build script and the loaders disagree.
  it("matches the content on disk", () => {
    const tracks = loadTracks();
    expect(manifest.getTracks()).toEqual(tracks);
    expect(manifest.getCategories()).toEqual(loadCategories(tracks));
  });

  it("is shared and frozen", () => {
    expect(manifest.getTracks()).toBe(manifest.getTracks());
    expect(() => manifest.getTracks().pop()).toThrow(TypeError);
  });

  it("has the items of every lesson", () => {
    for (const lesson of allLessons(manifest.getTracks())) {
      expect(manifest.getLessonItems(lesson), lesson.id).toBeDefined();
    }
  });
});

describe("lookups", () => {
  it("find tracks, modules, lessons, and recipes by slug", () => {
    const lesson = manifest.getLesson(
      "cs-for-working-devs",
      "big-o",
      "big-o-in-everyday-code",
    )!;
    expect(lesson.id).toBe("big-o-in-everyday-code");
    expect(manifest.getLessonById("big-o-in-everyday-code")).toBe(lesson);
    expect(manifest.getLessonById("nope")).toBeUndefined();
    expect(manifest.getTrack("cs-for-working-devs")?.slug).toBe(
      "cs-for-working-devs",
    );
    expect(manifest.getModule("cs-for-working-devs", "big-o")?.slug).toBe(
      "big-o",
    );
    expect(manifest.getLesson("cs-for-working-devs", "big-o", "nope")).toBe(
      undefined,
    );
    expect(manifest.getTrack("nope")).toBeUndefined();
    expect(manifest.getRecipe("not-a-recipe")).toBeUndefined();

    const recipe = manifest.getCategories()[0].recipes[0];
    expect(manifest.getRecipe(recipe.slug)).toBe(recipe);
    expect(manifest.getRecipeLinks(recipe).related).toHaveLength(
      recipe.related.length,
    );
  });

  it("read a lesson's exercises and questions", () => {
    const { exercises } = manifest.getLessonItems(
      manifest.getLesson(
        "cs-for-working-devs",
        "big-o",
        "big-o-in-everyday-code",
      )!,
    );
    const tests = exercises.get("first-duplicate")?.tests;
    expect(tests?.python.map((t) => t.name)).toContain("no duplicates");
    expect(tests?.javascript.length).toBe(tests?.python.length);

    const { questions } = manifest.getLessonItems(
      manifest.getLesson(
        "foundations",
        "values-and-variables",
        "values-and-types",
      )!,
    );
    expect(questions.size).toBeGreaterThan(0);
  });

  it("throw for a lesson the manifest doesn't have", () => {
    const [lesson] = allLessons(manifest.getTracks());
    expect(() => manifest.getLessonItems({ ...lesson, id: "gone" })).toThrow(
      /"gone" isn't in the content manifest/,
    );
  });
});

describe("in development", () => {
  it("reads content from disk on every call, so edits show up", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const dev = await import("./index");
    const spy = vi.spyOn(fs, "readFileSync");

    const [lesson] = allLessons(dev.getTracks());
    expect(dev.getTracks()).not.toBe(dev.getTracks());
    dev.getLessonItems({ ...lesson, id: "not-in-the-manifest" });
    expect(spy).toHaveBeenCalledWith(
      path.join(CONTENT_ROOT, lesson.file),
      "utf8",
    );
    expect(dev.getCategories()).not.toBe(dev.getCategories());
  });

  it("freezes what it reads, like the manifest", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const dev = await import("./index");
    expect(() => dev.getTracks().pop()).toThrow(TypeError);
    expect(() => dev.getCategories()[0].recipes.pop()).toThrow(TypeError);
  });
});
