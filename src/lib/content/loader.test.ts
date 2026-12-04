import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ContentError,
  getLesson,
  getModule,
  getTrack,
  getTracks,
} from "./loader";

const roots: string[] = [];

/** Writes a content folder to a temp dir. Objects are serialized as JSON. */
function contentTree(files: Record<string, string | object>) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bytewise-content-"));
  roots.push(root);
  for (const [file, body] of Object.entries(files)) {
    const full = path.join(root, file);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(
      full,
      typeof body === "string" ? body : JSON.stringify(body),
    );
  }
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

type Overrides = Record<string, unknown>;

const lesson = (slug: string, file: string, overrides: Overrides = {}) => ({
  slug,
  title: `Lesson ${slug}`,
  summary: "A lesson.",
  minutes: 5,
  file,
  ...overrides,
});

const mod = (slug: string, lessons: object[] = [], overrides: Overrides = {}) => ({
  slug,
  title: `Module ${slug}`,
  description: "A module.",
  lessons,
  ...overrides,
});

const track = (slug: string, modules: object[] = [], overrides: Overrides = {}) => ({
  slug,
  title: `Track ${slug}`,
  description: "A track.",
  audience: "Everyone",
  modules,
  ...overrides,
});

const curriculum = (...tracks: object[]) => ({ "curriculum.json": { tracks } });

describe("getTracks", () => {
  it("returns no tracks when there's no curriculum.json", () => {
    expect(getTracks("/definitely/not/a/real/path")).toEqual([]);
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
});

describe("validation errors", () => {
  function expectError(files: Record<string, string | object>, message: RegExp) {
    const root = contentTree(files);
    expect(() => getTracks(root)).toThrow(ContentError);
    expect(() => getTracks(root)).toThrow(message);
  }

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
        ...curriculum(
          track("t", [mod("m", [lesson("l", "l.mdx", { minuts: 10 })])]),
        ),
        "l.mdx": "# L",
      },
      /Unrecognized key: "minuts"/,
    );
  });

  it("rejects non-integer minutes", () => {
    expectError(
      {
        ...curriculum(
          track("t", [mod("m", [lesson("l", "l.mdx", { minutes: 7.5 })])]),
        ),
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
      curriculum(
        track("a", [mod("intro")]),
        track("b", [mod("intro")]),
      ),
    );
    expect(() => getTracks(root)).not.toThrow();
  });

  it("rejects lesson files outside content/ or that aren't .mdx", () => {
    expectError(
      curriculum(track("t", [mod("m", [lesson("l", "../secret.mdx")])])),
      /must be a path inside content\//,
    );
    expectError(
      curriculum(track("t", [mod("m", [lesson("l", "notes.md")])])),
      /must be an \.mdx file/,
    );
  });

  it("rejects lesson files that don't exist", () => {
    expectError(
      curriculum(track("t", [mod("m", [lesson("l", "missing.mdx")])])),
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
        ...curriculum(track("t", [mod("m", [lesson("l", "l.mdx")])])),
        "l.mdx": "---\ntitle: Old style\n---\n\n# L",
      },
      /l\.mdx: remove the frontmatter; lesson metadata belongs in curriculum\.json/,
    );
  });
});

describe("the real content folder", () => {
  it("is valid", () => {
    expect(() => getTracks()).not.toThrow();
  });
});
