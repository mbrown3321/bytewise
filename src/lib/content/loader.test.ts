import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ContentError,
  getLesson,
  getModule,
  getTrack,
  getTracks,
  readLessonSource,
} from "./loader";
import { contentTree, curriculum, lesson, mod, track } from "./test-fixtures";

afterEach(() => {
  vi.unstubAllEnvs();
});

type Overrides = Record<string, unknown>;

/** A curriculum with one lesson, t/m/l, whose body is at `file`. */
const oneLesson = (file: string, overrides: Overrides = {}) =>
  curriculum(track("t", [mod("m", [lesson("l", file, overrides)])]));

describe("getTracks", () => {
  it("caches the result for each content root", () => {
    vi.stubEnv("NODE_ENV", "production");
    const root = contentTree(curriculum(track("foundations")));
    const first = getTracks(root);

    fs.rmSync(path.join(root, "curriculum.json"));
    expect(getTracks(root)).toBe(first);
  });

  it("freezes the shared result so callers can't change it", () => {
    const root = contentTree(curriculum(track("b"), track("a", [mod("m")])));
    const tracks = getTracks(root);
    expect(() => tracks.reverse()).toThrow(TypeError);
    expect(() => tracks[1].modules.pop()).toThrow(TypeError);
  });

  it("re-reads content on every call in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    const root = contentTree(curriculum(track("foundations")));
    getTracks(root);

    fs.writeFileSync(
      path.join(root, "curriculum.json"),
      JSON.stringify({ tracks: [track("changed")] }),
    );
    expect(getTracks(root).map((t) => t.slug)).toEqual(["changed"]);
  });

  it("keeps the order from curriculum.json, not file names", () => {
    const root = contentTree({
      ...curriculum(
        track("zeta", [
          mod("second", [
            lesson("c-lesson", "z/3.mdx"),
            lesson("a-lesson", "z/1.mdx"),
            lesson("b-lesson", "z/2.mdx"),
          ]),
          mod("first"),
        ]),
        track("alpha"),
      ),
      "z/1.mdx": "# One",
      "z/2.mdx": "# Two",
      "z/3.mdx": "# Three",
    });

    const tracks = getTracks(root);
    expect(tracks.map((t) => t.slug)).toEqual(["zeta", "alpha"]);
    expect(tracks[0].modules.map((m) => m.slug)).toEqual(["second", "first"]);
    expect(tracks[0].modules[0].lessons.map((l) => l.slug)).toEqual([
      "c-lesson",
      "a-lesson",
      "b-lesson",
    ]);
  });

  it("uses slugs from the JSON, independent of folder and file names", () => {
    const root = contentTree({
      ...curriculum(
        track("foundations", [
          mod("first-programs", [
            lesson("what-is-a-program", "01 Foundations/Intro_Lesson.mdx"),
          ]),
        ]),
      ),
      "01 Foundations/Intro_Lesson.mdx": "# Hello",
    });

    const [t] = getTracks(root);
    expect(t).toMatchObject({ slug: "foundations", audience: "Everyone" });
    expect(t.modules[0]).toMatchObject({
      slug: "first-programs",
      trackSlug: "foundations",
    });
    expect(t.modules[0].lessons[0]).toEqual({
      id: "what-is-a-program",
      slug: "what-is-a-program",
      trackSlug: "foundations",
      moduleSlug: "first-programs",
      title: "Lesson what-is-a-program",
      summary: "A lesson.",
      minutes: 5,
      file: "01 Foundations/Intro_Lesson.mdx",
    });
  });

  it("allows tracks and modules with no children yet", () => {
    const root = contentTree(
      curriculum(track("foundations"), track("cs", [mod("big-o")])),
    );

    const tracks = getTracks(root);
    expect(tracks[0].modules).toEqual([]);
    expect(tracks[1].modules[0].lessons).toEqual([]);
  });
});

describe("lookups", () => {
  const files = {
    ...curriculum(
      track("foundations", [
        mod("basics", [lesson("variables", "foundations/variables.mdx")]),
      ]),
    ),
    "foundations/variables.mdx": "# Variables",
  };

  it("finds a track, module, and lesson by slug", () => {
    const root = contentTree(files);
    expect(getTrack("foundations", root)?.title).toBe("Track foundations");
    expect(getModule("foundations", "basics", root)?.title).toBe(
      "Module basics",
    );
    expect(getLesson("foundations", "basics", "variables", root)?.file).toBe(
      "foundations/variables.mdx",
    );
  });

  it("returns undefined for unknown slugs", () => {
    const root = contentTree(files);
    expect(getTrack("nope", root)).toBeUndefined();
    expect(getModule("foundations", "nope", root)).toBeUndefined();
    expect(getLesson("foundations", "basics", "nope", root)).toBeUndefined();
    expect(getLesson("nope", "basics", "variables", root)).toBeUndefined();
  });

  it("reads a lesson's MDX body", () => {
    const root = contentTree(files);
    const found = getLesson("foundations", "basics", "variables", root);
    expect(found && readLessonSource(found, root)).toBe("# Variables");
  });
});

describe("validation errors", () => {
  function expectError(
    files: Record<string, string | object>,
    message: RegExp,
  ) {
    const root = contentTree(files);
    expect(() => getTracks(root)).toThrow(ContentError);
    expect(() => getTracks(root)).toThrow(message);
  }

  it("reports a missing curriculum.json instead of returning no tracks", () => {
    expectError({ "notes.txt": "" }, /curriculum\.json: not found/);
  });

  it("reports read failures separately from invalid JSON", () => {
    expectError(
      { "curriculum.json/placeholder.txt": "" },
      /curriculum\.json: can't read \(EISDIR/,
    );
  });

  it("reports invalid JSON with the file path", () => {
    expectError(
      { "curriculum.json": "{ tracks: oops" },
      /curriculum\.json: invalid JSON/,
    );
  });

  it("reports missing fields with their location", () => {
    expectError(
      curriculum({ slug: "foundations", title: "Foundations", modules: [] }),
      /invalid fields[\s\S]*tracks\[0\]\.description/,
    );
  });

  it("rejects unknown keys so typos don't go unnoticed", () => {
    expectError(
      {
        ...oneLesson("l.mdx", { minuts: 10 }),
        "l.mdx": "# L",
      },
      /Unrecognized key: "minuts"/,
    );
  });

  it("rejects non-integer minutes", () => {
    expectError(
      {
        ...oneLesson("l.mdx", { minutes: 7.5 }),
        "l.mdx": "# L",
      },
      /expected int[\s\S]*minutes/,
    );
  });

  it("rejects slugs that aren't URL-safe", () => {
    expectError(
      curriculum(track("Foundations Track")),
      /lowercase letters, numbers, and single hyphens[\s\S]*tracks\[0\]\.slug/,
    );
  });

  it("rejects duplicate slugs among siblings", () => {
    expectError(
      curriculum(track("t", [mod("basics"), mod("basics")])),
      /duplicate module slug "basics" in track "t"/,
    );
  });

  it("allows the same slug under different parents", () => {
    const root = contentTree(
      curriculum(track("a", [mod("intro")]), track("b", [mod("intro")])),
    );
    expect(() => getTracks(root)).not.toThrow();
  });

  it("requires every lesson to have an id", () => {
    expectError(
      { ...oneLesson("l.mdx", { id: undefined }), "l.mdx": "# L" },
      /invalid fields[\s\S]*lessons\[0\]\.id/,
    );
  });

  it("rejects lesson ids that aren't slugs", () => {
    expectError(
      { ...oneLesson("l.mdx", { id: "L 1" }), "l.mdx": "# L" },
      /lowercase letters, numbers, and single hyphens[\s\S]*lessons\[0\]\.id/,
    );
  });

  it("rejects a lesson id used twice anywhere in the curriculum", () => {
    expectError(
      {
        ...curriculum(
          track("a", [mod("m", [lesson("intro", "a.mdx")])]),
          track("b", [mod("m", [lesson("intro", "b.mdx")])]),
        ),
        "a.mdx": "# A",
        "b.mdx": "# B",
      },
      /lessons "a\/m\/intro" and "b\/m\/intro" both have the id "intro"/,
    );
  });

  it("requires a lesson's id to be its slug until MAT-280", () => {
    expectError(
      { ...oneLesson("l.mdx", { id: "other" }), "l.mdx": "# L" },
      /lesson "t\/m\/l" must use its slug as its id until MAT-280/,
    );
  });

  it("rejects a published id that no lesson has", () => {
    expectError(
      {
        ...oneLesson("l.mdx"),
        "lesson-ids.json": { published: ["l", "removed"], retired: [] },
        "l.mdx": "# L",
      },
      /lesson-ids\.json: no lesson has the published id "removed"/,
    );
  });

  it("rejects a lesson whose id isn't published", () => {
    expectError(
      {
        ...oneLesson("l.mdx"),
        "lesson-ids.json": { published: [], retired: [] },
        "l.mdx": "# L",
      },
      /lesson-ids\.json: add the id "l" of lesson "t\/m\/l" to "published"/,
    );
  });

  it("accepts a removed lesson's id as retired", () => {
    const root = contentTree({
      ...oneLesson("l.mdx"),
      "lesson-ids.json": { published: ["l"], retired: ["gone"] },
      "l.mdx": "# L",
    });
    expect(() => getTracks(root)).not.toThrow();
  });

  it("rejects a lesson that reuses a retired id", () => {
    expectError(
      {
        ...oneLesson("l.mdx"),
        "lesson-ids.json": { published: [], retired: ["l"] },
        "l.mdx": "# L",
      },
      /curriculum\.json: lesson "t\/m\/l" uses the retired id "l"/,
    );
  });

  it("rejects an id listed twice", () => {
    expectError(
      {
        ...oneLesson("l.mdx"),
        "lesson-ids.json": { published: ["l", "l"], retired: [] },
        "l.mdx": "# L",
      },
      /lesson-ids\.json: invalid fields[\s\S]*"l" is listed more than once \(in published\)/,
    );
    expectError(
      {
        ...oneLesson("l.mdx"),
        "lesson-ids.json": { published: ["l"], retired: ["l"] },
        "l.mdx": "# L",
      },
      /"l" is listed more than once \(in published and retired\)/,
    );
  });

  it("requires the list of published lesson ids", () => {
    const files: Record<string, string | object> = {
      ...oneLesson("l.mdx"),
      "l.mdx": "# L",
    };
    delete files["lesson-ids.json"];
    expectError(files, /lesson-ids\.json: not found/);
  });

  it("rejects lesson files outside content/ or that aren't .mdx", () => {
    expectError(oneLesson("../secret.mdx"), /must be a path inside content\//);
    expectError(oneLesson("notes.md"), /must be an \.mdx file/);
  });

  it("rejects absolute and Windows-style lesson paths", () => {
    for (const file of ["/etc/l.mdx", "C:/l.mdx", "c:l.mdx"]) {
      expectError(oneLesson(file), /must be a path inside content\//);
    }
    expectError(oneLesson("..\\secret.mdx"), /use forward slashes/);
  });

  it("rejects lesson files that don't exist", () => {
    expectError(
      oneLesson("missing.mdx"),
      /lesson "t\/m\/l" points to missing\.mdx, which doesn't exist/,
    );
  });

  it("rejects two lessons sharing one file", () => {
    expectError(
      {
        ...curriculum(
          track("t", [
            mod("m", [lesson("one", "same.mdx"), lesson("two", "same.mdx")]),
          ]),
        ),
        "same.mdx": "# Same",
      },
      /lessons "t\/m\/one" and "t\/m\/two" both use same\.mdx/,
    );
  });

  it("rejects two lessons sharing one file under different spellings", () => {
    expectError(
      {
        ...curriculum(
          track("t", [
            mod("m", [
              lesson("one", "intro/a.mdx"),
              lesson("two", "./intro//a.mdx"),
            ]),
          ]),
        ),
        "intro/a.mdx": "# A",
      },
      /lessons "t\/m\/one" and "t\/m\/two" both use intro\/a\.mdx/,
    );
  });

  it("accepts and normalizes a ./ path to a used file", () => {
    const root = contentTree({
      ...oneLesson("./basics/a.mdx"),
      "basics/a.mdx": "# A",
    });
    expect(getLesson("t", "m", "l", root)?.file).toBe("basics/a.mdx");
  });

  it("rejects a lesson file that is a folder", () => {
    expectError(
      {
        ...oneLesson("intro.mdx"),
        "intro.mdx/image.png": "",
      },
      /points to intro\.mdx, which doesn't exist/,
    );
  });

  it("treats lesson file names as case-sensitive on every platform", () => {
    expectError(
      {
        ...oneLesson("Basics/Intro.mdx"),
        "basics/intro.mdx": "# Intro",
      },
      /doesn't exist \(did you mean basics\/intro\.mdx\?/,
    );
  });

  it("checks .mdx files inside symlinked folders", () => {
    const shared = contentTree({ "forgotten.mdx": "# Forgotten" });
    const root = contentTree(curriculum(track("t")));
    fs.symlinkSync(shared, path.join(root, "shared"), "dir");
    expect(() => getTracks(root)).toThrow(
      /shared\/forgotten\.mdx: not used by any lesson/,
    );
  });

  it("lists a folder under every name that reaches it", () => {
    // Whichever name the OS lists first, the alias is reported unused.
    const root = contentTree({
      ...oneLesson("basics/a.mdx"),
      "basics/a.mdx": "# A",
    });
    fs.symlinkSync(path.join(root, "basics"), path.join(root, "alias"), "dir");
    expect(() => getTracks(root)).toThrow(
      /alias\/a\.mdx: not used by any lesson/,
    );
  });

  it("stops at symlink loops", () => {
    const root = contentTree({ ...oneLesson("a/l.mdx"), "a/l.mdx": "# L" });
    fs.symlinkSync(path.join(root, "a"), path.join(root, "a/self"), "dir");
    expect(() => getTracks(root)).not.toThrow();
  });

  it("reports a symlink that can't be followed", () => {
    const root = contentTree(curriculum(track("t")));
    fs.symlinkSync("loop.mdx", path.join(root, "loop.mdx"));
    expect(() => getTracks(root)).toThrow(
      /loop\.mdx: can't follow symlink \(ELOOP/,
    );
  });

  it("rejects lesson files in hidden folders", () => {
    expectError(
      { ...oneLesson(".drafts/wip.mdx"), ".drafts/wip.mdx": "# WIP" },
      /hidden files and folders can't hold lessons/,
    );
  });

  it("ignores hidden folders and files", () => {
    const root = contentTree({
      ...curriculum(track("t")),
      ".drafts/wip.mdx": "# WIP",
      ".scratch.mdx": "# Scratch",
    });
    expect(() => getTracks(root)).not.toThrow();
  });

  it("rejects .mdx files that no lesson uses", () => {
    expectError(
      {
        ...curriculum(track("t")),
        "drafts/forgotten.mdx": "# Forgotten",
      },
      /drafts\/forgotten\.mdx: not used by any lesson in curriculum\.json/,
    );
  });

  it("rejects frontmatter in lesson files", () => {
    expectError(
      {
        ...oneLesson("l.mdx"),
        "l.mdx": "---\ntitle: Old style\n---\n\n# L",
      },
      /l\.mdx: remove the frontmatter; lesson metadata belongs in curriculum\.json/,
    );
  });

  it("rejects frontmatter after a byte-order mark or blank lines", () => {
    for (const body of [
      "\uFEFF---\ntitle: x\n---\n",
      "\n\n---\ntitle: x\n---\n",
    ]) {
      expectError(
        {
          ...oneLesson("l.mdx"),
          "l.mdx": body,
        },
        /remove the frontmatter/,
      );
    }
  });
});

describe("the real content folder", () => {
  it("is valid", () => {
    expect(() => getTracks()).not.toThrow();
  });
});
