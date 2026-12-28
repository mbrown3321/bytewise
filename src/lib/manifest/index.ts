import "server-only";
import {
  findLesson,
  findModule,
  findTrack,
  loadTracks,
  type LessonSummary,
  type Track,
} from "@/lib/content/loader";
import type { LessonItems } from "@/lib/content/lesson-plugins";
import {
  type Category,
  findRecipe,
  loadCategories,
  type Recipe,
  recipeLinks,
} from "@/lib/recipes/loader";
import {
  allLessons,
  deepFreeze,
  fromJson,
  type Manifest,
  type ManifestJson,
  readItems,
} from "./build";
// Written by scripts/build-manifest.ts (npm run content:manifest), which
// predev, prebuild, pretypecheck, and pretest run.
import generated from "./manifest.generated.json";

// What pages and server actions know about the curriculum and the git
// recipes, from the manifest validated at build time, so no request reads
// curriculum.json or parses a lesson for its exercises and quiz answers.
// Server-only: the manifest holds every exercise's hidden tests and every
// quiz's answers. In development the same reads come straight from disk, so
// content edits show up without restarting `npm run dev`, and are frozen
// like the manifest's, so code that mutates them fails there too.

const DEV = process.env.NODE_ENV === "development";

let manifest: Manifest | undefined;
const built = () =>
  (manifest ??= fromJson(generated as unknown as ManifestJson));

export const getTracks = (): Track[] =>
  DEV ? deepFreeze(loadTracks()) : built().tracks;

export const getTrack = (trackSlug: string) =>
  findTrack(getTracks(), trackSlug);

export const getModule = (trackSlug: string, moduleSlug: string) =>
  findModule(getTracks(), trackSlug, moduleSlug);

export const getLesson = (
  trackSlug: string,
  moduleSlug: string,
  lessonSlug: string,
) => findLesson(getTracks(), trackSlug, moduleSlug, lessonSlug);

/** A lesson by its permanent id. */
export const getLessonById = (id: string): LessonSummary | undefined =>
  allLessons(getTracks()).find((lesson) => lesson.id === id);

/** A lesson's exercises and quiz questions: what the server checks work against. */
export function getLessonItems(lesson: LessonSummary): LessonItems {
  if (DEV) return readItems(lesson);
  const items = built().items.get(lesson.id);
  if (!items) {
    throw new Error(`lesson "${lesson.id}" isn't in the content manifest`);
  }
  return items;
}

export const getCategories = (): Category[] =>
  DEV ? deepFreeze(loadCategories(loadTracks())) : built().categories;

export const getRecipe = (slug: string): Recipe | undefined =>
  findRecipe(getCategories(), slug);

/** A recipe's lessons and related recipes. */
export const getRecipeLinks = (recipe: Recipe) =>
  recipeLinks(recipe, getCategories(), getTracks());
