import path from "node:path";
import {
  assertUnique,
  checkMdxFiles,
  ContentError,
  findLesson,
  type LessonSummary,
  parseJsonFile,
  readLessonSource,
  type Track,
} from "@/lib/content/loader";
import {
  recipesFileSchema,
  type CategoryConfig,
  type RecipeConfig,
} from "./schema";

// recipes/recipes.json defines the git reference: categories of recipes,
// each with its URL slug, metadata, and the .mdx file holding its body. The
// rules mirror content/curriculum.json: loadCategories validates every
// recipe, including its links to lessons and other recipes, so one bad entry
// fails the build. Like the curriculum, pages read the result from the
// manifest (src/lib/manifest).

export const RECIPES_ROOT = path.join(process.cwd(), "recipes");

const RECIPES_FILE = "recipes.json";

export type Recipe = RecipeConfig & { categorySlug: string };

export type Category = Omit<CategoryConfig, "recipes"> & {
  recipes: Recipe[];
};

/**
 * Reads and validates the recipes in `root`, checking their lesson links
 * against `tracks`. Throws a ContentError.
 */
export function loadCategories(
  tracks: readonly Track[],
  root = RECIPES_ROOT,
): Category[] {
  const file = path.join(root, RECIPES_FILE);
  const { categories } = parseJsonFile(file, recipesFileSchema);
  const recipes = categories.flatMap((category) => category.recipes);

  assertUnique(file, categories, "category", "recipes.json");
  assertUnique(file, recipes, "recipe", "recipes.json");
  checkLinks(file, recipes, tracks);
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

export const findRecipe = (categories: readonly Category[], slug: string) =>
  categories
    .flatMap((category) => category.recipes)
    .find((recipe) => recipe.slug === slug);

/** A recipe's MDX body, read when its page renders. */
export const readRecipeSource = (
  recipe: Pick<RecipeConfig, "file">,
  root = RECIPES_ROOT,
) => readLessonSource(recipe, root);

/** The lesson a "track/module/lesson" link names, if it's in `tracks`. */
function lessonAt(tracks: readonly Track[], link: string) {
  const [track, mod, slug] = link.split("/");
  return findLesson(tracks, track, mod, slug);
}

/**
 * A recipe's lessons and related recipes, which loadCategories has checked
 * exist.
 */
export function recipeLinks(
  recipe: Pick<RecipeConfig, "lessons" | "related">,
  categories: readonly Category[],
  tracks: readonly Track[],
): { lessons: LessonSummary[]; related: Recipe[] } {
  return {
    lessons: recipe.lessons.map((link) => lessonAt(tracks, link)!),
    related: recipe.related.map((slug) => findRecipe(categories, slug)!),
  };
}

/** Related recipes and lessons must exist, so links never 404. */
function checkLinks(
  file: string,
  recipes: RecipeConfig[],
  tracks: readonly Track[],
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
      if (!lessonAt(tracks, lesson)) {
        throw new ContentError(
          file,
          `${where} links to lesson "${lesson}", which isn't in the curriculum`,
        );
      }
    }
  }
}
