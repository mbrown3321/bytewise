import Link from "next/link";
import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import type { LessonSummary } from "@/lib/content/loader";
import { lessonHref } from "@/lib/content/urls";
import type { Recipe } from "@/lib/recipes/loader";
import { GIT_PATH, recipeHref } from "@/lib/recipes/urls";
import { linkClass } from "@/lib/site";
import { SafetyBadge } from "./safety-badge";

/**
 * The frame around a git recipe: breadcrumbs, title, summary, safety level,
 * and links to lessons and related recipes. `children` is the recipe body.
 */
export function RecipePage({
  recipe,
  lessons,
  related,
  children,
}: {
  recipe: Recipe;
  lessons: LessonSummary[];
  related: Recipe[];
  children: ReactNode;
}) {
  return (
    <article className="container-page py-12 sm:py-16">
      <Breadcrumbs crumbs={[{ href: GIT_PATH, label: "Git recipes" }]} />
      <header className="max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {recipe.title}
        </h1>
        <p className="mt-3 text-lg text-pretty text-muted">{recipe.summary}</p>
        <div className="mt-4">
          <SafetyBadge safety={recipe.safety} detailed />
        </div>
      </header>

      <div className="prose mt-10 max-w-3xl">{children}</div>

      <LinkList
        title="Learn how it works"
        links={lessons.map((lesson) => ({
          href: lessonHref(lesson),
          title: lesson.title,
        }))}
      />
      <LinkList
        title="Related recipes"
        links={related.map((other) => ({
          href: recipeHref(other),
          title: other.title,
        }))}
      />
    </article>
  );
}

/** A titled list of links, or nothing when there are none. */
function LinkList({
  title,
  links,
}: {
  title: string;
  links: { href: string; title: string }[];
}) {
  if (links.length === 0) return null;
  return (
    <section className="mt-12 max-w-3xl border-t border-border pt-8">
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="mt-3 grid gap-2">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className={linkClass}>
              {link.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
