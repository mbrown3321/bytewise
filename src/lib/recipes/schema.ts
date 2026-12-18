import { z } from "zod";
import {
  mdxFileSchema,
  SLUG_PATTERN,
  slugSchema,
  text,
} from "@/lib/content/schema";

// Shape of recipes/recipes.json, the git reference at /git. Categories group
// recipes on the index page; array order is display order. Recipe slugs are
// URL segments (/git/<slug>), so they're unique across all categories.

/** How much history a recipe changes, from harmless to risky. */
export const SAFETY_LEVELS = [
  "safe",
  "rewrites-local-history",
  "discards-uncommitted-work",
  "rewrites-shared-history",
] as const;

export type Safety = (typeof SAFETY_LEVELS)[number];

/** A lesson as "track/module/lesson" slugs from content/curriculum.json. */
const lessonPath = z.string().refine((value) => {
  const parts = value.split("/");
  return parts.length === 3 && parts.every((p) => SLUG_PATTERN.test(p));
}, 'use "track/module/lesson" slugs');

export const recipeSchema = z.strictObject({
  slug: slugSchema,
  /** Phrased the way people search, e.g. "I committed to the wrong branch". */
  title: text,
  summary: text,
  safety: z.enum(SAFETY_LEVELS),
  /** Path to the recipe body, relative to recipes/. */
  file: mdxFileSchema("recipes", "recipes"),
  /** Lessons that explain the idea behind the recipe. */
  lessons: z.array(lessonPath).default([]),
  /** Slugs of other recipes worth reading next. */
  related: z.array(slugSchema).default([]),
});

export const categorySchema = z.strictObject({
  slug: slugSchema,
  title: text,
  recipes: z.array(recipeSchema),
});

export const recipesFileSchema = z.strictObject({
  categories: z.array(categorySchema),
});

export type RecipeConfig = z.infer<typeof recipeSchema>;
export type CategoryConfig = z.infer<typeof categorySchema>;
