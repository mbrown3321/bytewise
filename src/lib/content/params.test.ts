import { describe, expect, it } from "vitest";
import {
  lessonParams,
  moduleParams,
  PLACEHOLDER_SLUG,
  trackParams,
} from "./params";
import { loadTracks } from "./loader";
import { slugSchema } from "./schema";
import { contentTree, curriculum, lesson, mod, track } from "./test-fixtures";

describe("static params", () => {
  it("lists every track, module, and lesson", () => {
    const root = contentTree({
      ...curriculum(
        track("a", [
          mod("m1", [lesson("l1", "l1.mdx"), lesson("l2", "l2.mdx")]),
          mod("m2"),
        ]),
        track("b"),
      ),
      "l1.mdx": "Body",
      "l2.mdx": "Body",
    });
    expect(trackParams(loadTracks(root))).toEqual([
      { track: "a" },
      { track: "b" },
    ]);
    expect(moduleParams(loadTracks(root))).toEqual([
      { track: "a", module: "m1" },
      { track: "a", module: "m2" },
    ]);
    expect(lessonParams(loadTracks(root))).toEqual([
      { track: "a", module: "m1", lesson: "l1" },
      { track: "a", module: "m1", lesson: "l2" },
    ]);
  });

  it("falls back to a placeholder when a level is empty", () => {
    const root = contentTree(curriculum());
    const p = PLACEHOLDER_SLUG;
    expect(trackParams(loadTracks(root))).toEqual([{ track: p }]);
    expect(moduleParams(loadTracks(root))).toEqual([{ track: p, module: p }]);
    expect(lessonParams(loadTracks(root))).toEqual([
      { track: p, module: p, lesson: p },
    ]);
  });

  it("uses a placeholder that can never be a real slug", () => {
    expect(slugSchema.safeParse(PLACEHOLDER_SLUG).success).toBe(false);
  });
});
