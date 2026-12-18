"use client";

import Link from "next/link";
import { useId, useState } from "react";
import type { Safety } from "@/lib/recipes/schema";
import { recipeHref } from "@/lib/recipes/urls";
import { SafetyBadge } from "./safety-badge";

export type RecipeListItem = {
  slug: string;
  title: string;
  summary: string;
  safety: Safety;
};

export type RecipeGroup = {
  slug: string;
  title: string;
  recipes: RecipeListItem[];
};

/** Lowercase words, so "Undo  commit" matches "undo my last commit". */
const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean);

/** Whether every word of the query appears in the title or summary. */
export function matches(recipe: RecipeListItem, query: string) {
  const haystack = `${recipe.title} ${recipe.summary}`.toLowerCase();
  return words(query).every((word) => haystack.includes(word));
}

/** The recipes grouped by category, with a box that filters them as you type. */
export function RecipeSearch({ groups }: { groups: RecipeGroup[] }) {
  const [query, setQuery] = useState("");
  const inputId = useId();
  const shown = groups
    .map((group) => ({
      ...group,
      recipes: group.recipes.filter((recipe) => matches(recipe, query)),
    }))
    .filter((group) => group.recipes.length > 0);

  return (
    <div className="mt-10">
      <label htmlFor={inputId} className="sr-only">
        Search recipes
      </label>
      <input
        id={inputId}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="What do you want to do? Try “undo commit”"
        autoComplete="off"
        className="w-full max-w-2xl rounded-lg border border-border bg-surface px-4 py-2.5 placeholder:text-muted focus:border-accent focus:outline-none"
      />

      {shown.length === 0 ? (
        <p role="status" className="mt-10 text-muted">
          No recipes match “{query.trim()}”.
        </p>
      ) : (
        shown.map((group) => (
          <section
            key={group.slug}
            aria-labelledby={`${inputId}-${group.slug}`}
            className="mt-10"
          >
            <h2
              id={`${inputId}-${group.slug}`}
              className="text-xl font-semibold"
            >
              {group.title}
            </h2>
            <ul className="mt-4 grid gap-3">
              {group.recipes.map((recipe) => (
                <li key={recipe.slug}>
                  <Link
                    href={recipeHref(recipe)}
                    className="group block rounded-xl border border-border bg-surface p-5 transition-colors hover:border-accent"
                  >
                    <h3 className="font-semibold group-hover:text-accent">
                      {recipe.title}
                    </h3>
                    <p className="mt-1 text-muted">{recipe.summary}</p>
                    <div className="mt-3">
                      <SafetyBadge safety={recipe.safety} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
