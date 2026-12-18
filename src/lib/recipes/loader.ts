import path from "node:path";
import {
  assertUnique,
  checkMdxFiles,
  CONTENT_ROOT,
  ContentError,
  deepFreeze,
  getLesson,
  type LessonSummary,
  parseJsonFile,
  readLessonSource,
} from "@/lib/content/loader";
import {
  recipesFileSchema,
  type CategoryConfig,
  type RecipeConfig,
} from "./schema";

// recipes/recipes.json defines the git reference: categories of recipes,
// each with its URL slug, metadata, and the .mdx file holding its body. The
// rules mirror content/curriculum.json: the first call validates every
// recipe, including its links to lessons and other recipes, so one bad entry
// fails the build. Results are cached per root, except in development.

export const RECIPES_ROOT = path.join(process.cwd(), "recipes");

const RECIPES_FILE = "recipes.json";

export type Recipe = RecipeConfig & { categorySlug: string };

export type Category = Omit<CategoryConfig, "recipes"> & {
  recipes: Recipe[];
};

const cache = new Map<string, Category[]>();

export function getCategories(
  root = RECIPES_ROOT,
  contentRoot = CONTENT_ROOT,
): Category[] {
  // Lesson links are checked against contentRoot, so it's part of the key.
  const key = `${root}\0${contentRoot}`;
  const cached = cache.get(key);
  if (cached) return cached;

  // Frozen because every caller shares the cached result.
  const categories = deepFreeze(loadCategories(root, contentRoot));
  if (process.env.NODE_ENV !== "development") cache.set(key, categories);
  return categories;
}

export function getRecipe(
  slug: string,
  root = RECIPES_ROOT,
  contentRoot = CONTENT_ROOT,
): Recipe | undefined {
  return getCategories(root, contentRoot)
    .flatMap((category) => category.recipes)
    .find((recipe) => recipe.slug === slug);
}

/** A recipe's MDX body, read fresh so edits show up in development. */
export const readRecipeSource = (
  recipe: Pick<RecipeConfig, "file">,
  root = RECIPES_ROOT,
) => readLessonSource(recipe, root);

function loadCategories(root: string, contentRoot: string): Category[] {
  const file = path.join(root, RECIPES_FILE);
  const { categories } = parseJsonFile(file, recipesFileSchema);
  const recipes = categories.flatMap((category) => category.recipes);

  assertUnique(file, categories, "category", "recipes.json");
  assertUnique(file, recipes, "recipe", "recipes.json");
  checkLinks(file, recipes, contentRoot);
  checkMdxFiles(
    root,
    file,
    recipes.map(({ slug, file }) => ({ name: slug, file })),
    "recipe",
  );

  return categories.map((category) => ({
    ...category,
    recipes: category.recipes.map((recipe) => ({
      ...recipe,
      categorySlug: category.slug,
    })),
  }));
}

/** The lesson a "track/module/lesson" link names, if it's in the curriculum. */
function lessonAt(link: string, contentRoot: string) {
  const [track, mod, slug] = link.split("/");
  return getLesson(track, mod, slug, contentRoot);
}

/** A recipe's lessons and related recipes, which the loader has checked exist. */
export function getRecipeLinks(
  recipe: Pick<RecipeConfig, "lessons" | "related">,
  root = RECIPES_ROOT,
  contentRoot = CONTENT_ROOT,
): { lessons: LessonSummary[]; related: Recipe[] } {
  return {
    lessons: recipe.lessons.map((link) => lessonAt(link, contentRoot)!),
    related: recipe.related.map((slug) => getRecipe(slug, root, contentRoot)!),
  };
}

/** Related recipes and lessons must exist, so links never 404. */
function checkLinks(
  file: string,
  recipes: RecipeConfig[],
  contentRoot: string,
) {
  const slugs = new Set(recipes.map((recipe) => recipe.slug));
  for (const recipe of recipes) {
    const where = `recipe "${recipe.slug}"`;
    const seen = new Set<string>();
    for (const related of recipe.related) {
      if (seen.has(related)) {
        throw new ContentError(file, `${where} lists "${related}" twice`);
      }
      seen.add(related);
      if (related === recipe.slug) {
        throw new ContentError(file, `${where} lists itself as related`);
      }
      if (!slugs.has(related)) {
        throw new ContentError(
          file,
          `${where} is related to "${related}", which doesn't exist`,
        );
      }
    }

    const seenLessons = new Set<string>();
    for (const lesson of recipe.lessons) {
      if (seenLessons.has(lesson)) {
        throw new ContentError(file, `${where} lists lesson "${lesson}" twice`);
      }
      seenLessons.add(lesson);
      if (!lessonAt(lesson, contentRoot)) {
        throw new ContentError(
          file,
          `${where} links to lesson "${lesson}", which isn't in the curriculum`,
        );
      }
    }
  }
}
