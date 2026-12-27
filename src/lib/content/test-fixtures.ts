import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach } from "vitest";

// Builders for temporary content folders, shared by the content tests.
// Importing this module registers cleanup of the folders after each test.

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

/** Writes a content folder to a temp dir. Objects are serialized as JSON. */
export function contentTree(files: Record<string, string | object>) {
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

type Overrides = Record<string, unknown>;

export const lesson = (
  slug: string,
  file: string,
  overrides: Overrides = {},
) => ({
  id: slug,
  slug,
  title: `Lesson ${slug}`,
  summary: "A lesson.",
  minutes: 5,
  file,
  ...overrides,
});

export const mod = (
  slug: string,
  lessons: object[] = [],
  overrides: Overrides = {},
) => ({
  slug,
  title: `Module ${slug}`,
  description: "A module.",
  lessons,
  ...overrides,
});

export const track = (
  slug: string,
  modules: object[] = [],
  overrides: Overrides = {},
) => ({
  slug,
  title: `Track ${slug}`,
  description: "A track.",
  audience: "Everyone",
  modules,
  ...overrides,
});

type LessonIds = { modules?: { lessons?: { id?: unknown }[] }[] };

/**
 * curriculum.json with these tracks, and lesson-ids.json listing their
 * lesson ids as published.
 */
export const curriculum = (...tracks: object[]) => ({
  "curriculum.json": { tracks },
  "lesson-ids.json": {
    published: (tracks as LessonIds[]).flatMap((track) =>
      (track.modules ?? []).flatMap((mod) =>
        (mod.lessons ?? []).map((lesson) => lesson.id),
      ),
    ),
    retired: [],
  },
});
