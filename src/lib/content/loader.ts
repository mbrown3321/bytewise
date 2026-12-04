import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import {
  curriculumSchema,
  type LessonConfig,
  type ModuleConfig,
  type TrackConfig,
} from "./schema";

// content/curriculum.json defines every track, module, and lesson: its URL
// slug, its metadata, and (for lessons) the .mdx file holding its body.
// Order in the JSON is display order; file and folder names don't matter.
// Every call validates the whole curriculum, so one bad entry fails the
// build instead of a single page.

export const CONTENT_ROOT = path.join(process.cwd(), "content");

const CURRICULUM_FILE = "curriculum.json";

export type LessonSummary = LessonConfig & {
  trackSlug: string;
  moduleSlug: string;
};

export type Module = Omit<ModuleConfig, "lessons"> & {
  trackSlug: string;
  lessons: LessonSummary[];
};

export type Track = Omit<TrackConfig, "modules"> & {
  modules: Module[];
};

export class ContentError extends Error {
  constructor(file: string, message: string) {
    super(`${file}: ${message}`);
    this.name = "ContentError";
  }
}

export function getTracks(root = CONTENT_ROOT): Track[] {
  const file = path.join(root, CURRICULUM_FILE);
  if (!fs.existsSync(file)) return [];

  const curriculum = parseCurriculum(file);
  checkUniqueSlugs(file, curriculum.tracks);
  checkLessonFiles(root, file, curriculum.tracks);

  return curriculum.tracks.map((track) => ({
    ...track,
    modules: track.modules.map((mod) => ({
      ...mod,
      trackSlug: track.slug,
      lessons: mod.lessons.map((lesson) => ({
        ...lesson,
        trackSlug: track.slug,
        moduleSlug: mod.slug,
      })),
    })),
  }));
}

export function getTrack(
  trackSlug: string,
  root = CONTENT_ROOT,
): Track | undefined {
  return getTracks(root).find((track) => track.slug === trackSlug);
}

export function getModule(
  trackSlug: string,
  moduleSlug: string,
  root = CONTENT_ROOT,
): Module | undefined {
  return getTrack(trackSlug, root)?.modules.find(
    (mod) => mod.slug === moduleSlug,
  );
}

export function getLesson(
  trackSlug: string,
  moduleSlug: string,
  lessonSlug: string,
  root = CONTENT_ROOT,
): LessonSummary | undefined {
  return getModule(trackSlug, moduleSlug, root)?.lessons.find(
    (lesson) => lesson.slug === lessonSlug,
  );
}

function parseCurriculum(file: string) {
  let data: unknown;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    throw new ContentError(file, `invalid JSON (${(error as Error).message})`);
  }
  const result = curriculumSchema.safeParse(data);
  if (!result.success) {
    throw new ContentError(
      file,
      `invalid fields\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}

/** Slugs become URL segments, so siblings must not share one. */
function checkUniqueSlugs(file: string, tracks: TrackConfig[]) {
  assertUnique(file, tracks, "track", "the curriculum");
  for (const track of tracks) {
    assertUnique(file, track.modules, "module", `track "${track.slug}"`);
    for (const mod of track.modules) {
      assertUnique(
        file,
        mod.lessons,
        "lesson",
        `module "${track.slug}/${mod.slug}"`,
      );
    }
  }
}

function assertUnique(
  file: string,
  items: { slug: string }[],
  kind: string,
  where: string,
) {
  const seen = new Set<string>();
  for (const { slug } of items) {
    if (seen.has(slug)) {
      throw new ContentError(file, `duplicate ${kind} slug "${slug}" in ${where}`);
    }
    seen.add(slug);
  }
}

/**
 * Every lesson's file must exist, hold only the lesson body, and be used
 * once; every .mdx file under content/ must belong to a lesson.
 */
function checkLessonFiles(root: string, file: string, tracks: TrackConfig[]) {
  const referenced = new Map<string, string>();
  for (const track of tracks) {
    for (const mod of track.modules) {
      for (const lesson of mod.lessons) {
        const where = `${track.slug}/${mod.slug}/${lesson.slug}`;
        const other = referenced.get(lesson.file);
        if (other) {
          throw new ContentError(
            file,
            `lessons "${other}" and "${where}" both use ${lesson.file}`,
          );
        }
        referenced.set(lesson.file, where);

        const full = path.join(root, lesson.file);
        if (!fs.existsSync(full)) {
          throw new ContentError(
            file,
            `lesson "${where}" points to ${lesson.file}, which doesn't exist`,
          );
        }
        if (/^---\r?\n/.test(fs.readFileSync(full, "utf8"))) {
          throw new ContentError(
            full,
            "remove the frontmatter; lesson metadata belongs in curriculum.json",
          );
        }
      }
    }
  }

  for (const mdx of listMdxFiles(root)) {
    if (!referenced.has(mdx)) {
      throw new ContentError(
        path.join(root, mdx),
        "not used by any lesson in curriculum.json",
      );
    }
  }
}

/** All .mdx files under root, as posix paths relative to it. */
function listMdxFiles(root: string, dir = ""): string[] {
  return fs
    .readdirSync(path.join(root, dir), { withFileTypes: true })
    .flatMap((entry) => {
      const rel = path.posix.join(dir, entry.name);
      if (entry.isDirectory()) return listMdxFiles(root, rel);
      return entry.name.endsWith(".mdx") ? [rel] : [];
    });
}
