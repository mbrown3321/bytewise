import path from "node:path";
import {
  assertUnique,
  ContentError,
  loadCollection,
  parseJsonFile,
  readMdxSource,
} from "./collection";
import {
  curriculumSchema,
  lessonIdsSchema,
  type LessonConfig,
  type ModuleConfig,
  type TrackConfig,
} from "./schema";

// content/curriculum.json defines every track, module, and lesson: its URL
// slug, its metadata, and (for lessons) the .mdx file holding its body.
// Order in the JSON is display order; file and folder names don't matter.
// loadTracks validates the whole curriculum, with the file rules recipes
// share (collection.ts) and the lesson id rules, so one bad entry fails the
// build instead of a single page. Pages and server actions don't call it:
// they read the manifest that scripts/build-manifest.ts writes with it
// (src/lib/manifest), except in development, where it runs on every request
// so content edits show up without a restart.

export const CONTENT_ROOT = path.join(process.cwd(), "content");

const CURRICULUM_FILE = "curriculum.json";
const LESSON_IDS_FILE = "lesson-ids.json";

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

/** Reads and validates the curriculum in `root`, throwing a ContentError. */
export function loadTracks(root = CONTENT_ROOT): Track[] {
  const curriculum = loadCollection({
    root,
    configFile: CURRICULUM_FILE,
    schema: curriculumSchema,
    kind: "lesson",
    entries: ({ tracks }) => lessonEntries(tracks),
    check: ({ tracks }, file, lessons) => {
      checkUniqueSlugs(file, tracks);
      checkIdsAreSlugs(file, lessons);
      checkLessonIds(root, file, lessons);
    },
  });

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

export const findTrack = (tracks: readonly Track[], trackSlug: string) =>
  tracks.find((track) => track.slug === trackSlug);

export const findModule = (
  tracks: readonly Track[],
  trackSlug: string,
  moduleSlug: string,
) =>
  findTrack(tracks, trackSlug)?.modules.find((mod) => mod.slug === moduleSlug);

export const findLesson = (
  tracks: readonly Track[],
  trackSlug: string,
  moduleSlug: string,
  lessonSlug: string,
) =>
  findModule(tracks, trackSlug, moduleSlug)?.lessons.find(
    (lesson) => lesson.slug === lessonSlug,
  );

/** A lesson's MDX body, read when its page renders. */
export const readLessonSource = (
  lesson: Pick<LessonConfig, "file">,
  root = CONTENT_ROOT,
) => readMdxSource(lesson, root);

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

/** Every lesson, named by its path ("track/module/lesson") for errors. */
function lessonEntries(tracks: TrackConfig[]) {
  return tracks.flatMap((track) =>
    track.modules.flatMap((mod) =>
      mod.lessons.map((lesson) => ({
        name: `${track.slug}/${mod.slug}/${lesson.slug}`,
        file: lesson.file,
        lesson,
      })),
    ),
  );
}

/**
 * Saved data refers to a lesson by its id, so ids are unique across the
 * curriculum and content/lesson-ids.json pins them: every lesson's id is
 * published, every published id belongs to a lesson, and a retired id (a
 * removed lesson's) is never used again, so a new lesson can't inherit an
 * old one's progress. The file only holds the current lists, so review has
 * to catch an id dropped from both.
 */
function checkLessonIds(
  root: string,
  file: string,
  lessons: { name: string; lesson: LessonConfig }[],
) {
  const names = new Map<string, string>();
  for (const { name, lesson } of lessons) {
    const other = names.get(lesson.id);
    if (other) {
      throw new ContentError(
        file,
        `lessons "${other}" and "${name}" both have the id "${lesson.id}"`,
      );
    }
    names.set(lesson.id, name);
  }

  const idsFile = path.join(root, LESSON_IDS_FILE);
  const { published, retired } = parseJsonFile(idsFile, lessonIdsSchema);
  for (const id of retired) {
    const name = names.get(id);
    if (name) {
      throw new ContentError(
        file,
        `lesson "${name}" uses the retired id "${id}"; give it a new id ` +
          `(and, until MAT-280, the same new slug)`,
      );
    }
  }
  for (const id of published) {
    if (!names.has(id)) {
      throw new ContentError(
        idsFile,
        `no lesson has the published id "${id}"; an id never changes, ` +
          `and a removed lesson's id moves to "retired"`,
      );
    }
  }
  const listed = new Set(published);
  for (const [id, name] of names) {
    if (!listed.has(id)) {
      throw new ContentError(
        idsFile,
        `add the id "${id}" of lesson "${name}" to "published"`,
      );
    }
  }
}

/**
 * The old progress tables key lessons by slug, so until MAT-280 drops them a
 * lesson's id is its slug: the new tables' backfill maps old rows to ids
 * without a lookup table, and with checkLessonIds, lesson slugs stay unique
 * and unchanged. MAT-280 deletes this check.
 */
function checkIdsAreSlugs(
  file: string,
  lessons: { name: string; lesson: LessonConfig }[],
) {
  for (const { name, lesson } of lessons) {
    if (lesson.id !== lesson.slug) {
      throw new ContentError(
        file,
        `lesson "${name}" must use its slug as its id until MAT-280 ` +
          `(it has the id "${lesson.id}")`,
      );
    }
  }
}
