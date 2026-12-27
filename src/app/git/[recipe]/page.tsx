import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LessonBody } from "@/components/lesson-body";
import { RecipePage } from "@/components/recipes/recipe-page";
import { PLACEHOLDER_SLUG } from "@/lib/content/params";
import { getCategories, getRecipe, getRecipeLinks } from "@/lib/manifest";
import { readRecipeSource } from "@/lib/recipes/loader";

export function generateStaticParams() {
  const slugs = getCategories().flatMap((c) => c.recipes.map((r) => r.slug));
  // With Cache Components, at least one entry is required.
  return (slugs.length > 0 ? slugs : [PLACEHOLDER_SLUG]).map((recipe) => ({
    recipe,
  }));
}

export async function generateMetadata({
  params,
}: PageProps<"/git/[recipe]">): Promise<Metadata> {
  const recipe = getRecipe((await params).recipe);
  return recipe
    ? { title: `${recipe.title} · Git recipes`, description: recipe.summary }
    : {};
}

export default async function Page({ params }: PageProps<"/git/[recipe]">) {
  const recipe = getRecipe((await params).recipe);
  if (!recipe) notFound();

  return (
    <RecipePage recipe={recipe} {...getRecipeLinks(recipe)}>
      <LessonBody
        source={readRecipeSource(recipe)}
        path={`recipes/${recipe.file}`}
      />
    </RecipePage>
  );
}
