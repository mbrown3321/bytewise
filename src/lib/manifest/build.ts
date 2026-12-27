import {
  CONTENT_ROOT,
  loadTracks,
  readLessonSource,
  type LessonSummary,
  type Track,
} from "@/lib/content/loader";
import {
  type LessonItems,
  readLessonItems,
} from "@/lib/content/lesson-plugins";
import type { ExerciseItem } from "@/lib/content/remark-exercise";
import type { QuizAnswerKey } from "@/lib/content/remark-quiz";
import {
  type Category,
  loadCategories,
  RECIPES_ROOT,
} from "@/lib/recipes/loader";

// The content manifest: everything the server knows about content/ and
// recipes/ apart from the page bodies, validated once.
// scripts/build-manifest.ts writes it as JSON before dev, build, typecheck,
// and tests; src/lib/manifest reads it.

/** The validated content the server reads, with lessons' items by id. */
export type Manifest = {
  tracks: Track[];
  categories: Category[];
  items: Map<string, LessonItems>;
};

/** A Manifest as JSON, with its Maps as [key, value] lists. */
export type ManifestJson = {
  tracks: Track[];
  categories: Category[];
  items: [
    string,
    {
      exercises: [string, ExerciseItem][];
      questions: [string, QuizAnswerKey][];
    },
  ][];
};

/** Validates the curriculum and recipes and reads every lesson's items. */
export function buildManifest(
  contentRoot = CONTENT_ROOT,
  recipesRoot = RECIPES_ROOT,
): Manifest {
  const tracks = loadTracks(contentRoot);
  return {
    tracks,
    categories: loadCategories(tracks, recipesRoot),
    items: new Map(
      allLessons(tracks).map((lesson) => [
        lesson.id,
        readItems(lesson, contentRoot),
      ]),
    ),
  };
}

/** A lesson's items, read from its MDX in `contentRoot`. */
export const readItems = (lesson: LessonSummary, contentRoot = CONTENT_ROOT) =>
  readLessonItems(
    readLessonSource(lesson, contentRoot),
    `content/${lesson.file}`,
  );

export const allLessons = (tracks: readonly Track[]) =>
  tracks.flatMap((track) => track.modules.flatMap((mod) => mod.lessons));

export const toJson = ({
  tracks,
  categories,
  items,
}: Manifest): ManifestJson => ({
  tracks,
  categories,
  items: [...items].map(([id, { exercises, questions }]) => [
    id,
    { exercises: [...exercises], questions: [...questions] },
  ]),
});

/**
 * The manifest toJson wrote. Its tracks and categories are frozen because
 * every caller shares them.
 */
export const fromJson = (json: ManifestJson): Manifest => ({
  tracks: deepFreeze(json.tracks),
  categories: deepFreeze(json.categories),
  items: new Map(
    json.items.map(([id, { exercises, questions }]) => [
      id,
      { exercises: new Map(exercises), questions: new Map(questions) },
    ]),
  ),
});

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}
