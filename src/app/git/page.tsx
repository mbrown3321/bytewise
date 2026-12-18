import type { Metadata } from "next";
import { RecipeSearch } from "@/components/recipes/recipe-search";
import { getCategories } from "@/lib/recipes/loader";

export const metadata: Metadata = {
  title: "Git recipes",
  description:
    "Quick answers for everyday git problems: undo a commit, fix the wrong branch, unstage a file, and more, with how risky each one is.",
};

export default function GitPage() {
  // Only what the list shows goes to the client.
  const groups = getCategories().map((category) => ({
    slug: category.slug,
    title: category.title,
    recipes: category.recipes.map(({ slug, title, summary, safety }) => ({
      slug,
      title,
      summary,
      safety,
    })),
  }));

  return (
    <div className="container-page py-12 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        Git recipes
      </h1>
      <p className="mt-3 max-w-2xl text-lg text-pretty text-muted">
        Find the git commands for what you&rsquo;re trying to do, and how to
        take them back.
      </p>
      <RecipeSearch groups={groups} />
    </div>
  );
}
