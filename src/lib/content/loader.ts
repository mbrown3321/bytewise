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
// The first call validates the whole curriculum, so one bad entry fails the
// build instead of a single page. Results are cached per root, except in
// development, where content edits should show up without a restart.

export const CONTENT_ROOT = path.join(process.cwd(), "content");

const CURRICULUM_FILE = "curriculum.json";

const cache = new Map<string, Track[]>();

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
  const cached = cache.get(root);
  if (cached) return cached;

  // Frozen because every caller shares the cached result.
  const tracks = deepFreeze(loadTracks(root));
  if (process.env.NODE_ENV !== "development") cache.set(root, tracks);
  return tracks;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

function loadTracks(root: string): Track[] {
  const file = path.join(root, CURRICULUM_FILE);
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

/** A lesson's MDX body, read fresh so edits show up in development. */
export function readLessonSource(
  lesson: Pick<LessonConfig, "file">,
  root = CONTENT_ROOT,
): string {
  // next.config.ts ships content/ with the server, so tracing can skip this.
  const file = path.join(/*turbopackIgnore: true*/ root, lesson.file);
  return fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8");
}

function parseCurriculum(file: string) {
  let raw: string;
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new ContentError(file, "not found");
    }
    throw new ContentError(file, `can't read (${(error as Error).message})`);
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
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
      throw new ContentError(
        file,
        `duplicate ${kind} slug "${slug}" in ${where}`,
      );
    }
    seen.add(slug);
  }
}

/**
 * Every lesson's file must exist, hold only the lesson body, and be used
 * once; every .mdx file under content/ must belong to a lesson.
 */
function checkLessonFiles(root: string, file: string, tracks: TrackConfig[]) {
  // Matching against this list, not the filesystem, keeps lookups
  // case-sensitive on macOS too, so local runs agree with Linux CI.
  const mdxFiles = listMdxFiles(root);
  const onDisk = new Set(mdxFiles);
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

        if (!onDisk.has(lesson.file)) {
          const match = mdxFiles.find(
            (mdx) => mdx.toLowerCase() === lesson.file.toLowerCase(),
          );
          throw new ContentError(
            file,
            `lesson "${where}" points to ${lesson.file}, which doesn't exist` +
              (match
                ? ` (did you mean ${match}? names are case-sensitive)`
                : ""),
          );
        }
        const full = path.join(root, lesson.file);
        // Allow a byte-order mark or blank lines before the opening fence.
        if (/^\uFEFF?\s*---\r?\n/.test(fs.readFileSync(full, "utf8"))) {
          throw new ContentError(
            full,
            "remove the frontmatter; lesson metadata belongs in curriculum.json",
          );
        }
      }
    }
  }

  for (const mdx of mdxFiles) {
    if (!referenced.has(mdx)) {
      throw new ContentError(
        path.join(root, mdx),
        "not used by any lesson in curriculum.json",
      );
    }
  }
}

/**
 * All .mdx files under root, as posix paths relative to it. Follows
 * symlinks, stopping at a folder that is already on the current path so
 * loops end, and skips hidden entries like editor or tool folders.
 */
function listMdxFiles(
  root: string,
  dir = "",
  ancestors: string[] = [],
): string[] {
  const full = path.join(root, dir);
  const real = fs.realpathSync(full);
  if (ancestors.includes(real)) return [];
  const chain = [...ancestors, real];

  return fs.readdirSync(full, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".")) return [];
    const rel = path.posix.join(dir, entry.name);
    const type = entry.isSymbolicLink() ? linkTarget(root, rel) : entry;
    if (type?.isDirectory()) return listMdxFiles(root, rel, chain);
    return type?.isFile() && entry.name.endsWith(".mdx") ? [rel] : [];
  });
}

/** What a symlink points to, or undefined for a broken link. */
function linkTarget(root: string, rel: string) {
  const full = path.join(root, rel);
  try {
    return fs.statSync(full, { throwIfNoEntry: false });
  } catch (error) {
    throw new ContentError(
      full,
      `can't follow symlink (${(error as Error).message})`,
    );
  }
}
