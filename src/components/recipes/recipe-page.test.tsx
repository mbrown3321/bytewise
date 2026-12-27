import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { LessonSummary } from "@/lib/content/loader";
import type { Recipe } from "@/lib/recipes/loader";
import { RecipePage } from "./recipe-page";

const recipeNamed = (
  slug: string,
  safety: Recipe["safety"] = "safe",
): Recipe => ({
  slug,
  categorySlug: "undo",
  title: `Recipe ${slug}`,
  summary: `About ${slug}.`,
  safety,
  file: `${slug}.mdx`,
  lessons: [],
  related: [],
});

const lesson: LessonSummary = {
  id: "commits",
  slug: "commits",
  trackSlug: "foundations",
  moduleSlug: "git",
  title: "Saving your work",
  summary: "Commits.",
  minutes: 10,
  file: "commits.mdx",
};

describe("RecipePage", () => {
  it("shows the title, summary, body, and what the safety level means", () => {
    render(
      <RecipePage
        recipe={recipeNamed("a", "rewrites-shared-history")}
        lessons={[]}
        related={[]}
      >
        <p>The body</p>
      </RecipePage>,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Recipe a" }),
    ).toBeInTheDocument();
    expect(screen.getByText("About a.")).toBeInTheDocument();
    expect(screen.getByText("The body")).toBeInTheDocument();
    expect(screen.getByText("Rewrites shared history")).toBeInTheDocument();
    expect(screen.getByText(/before you force-push/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Git recipes" })).toHaveAttribute(
      "href",
      "/git",
    );
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
  });

  it("links to lessons and related recipes", () => {
    render(
      <RecipePage
        recipe={recipeNamed("a")}
        lessons={[lesson]}
        related={[recipeNamed("b")]}
      >
        <p>The body</p>
      </RecipePage>,
    );
    expect(
      screen.getByRole("link", { name: "Saving your work" }),
    ).toHaveAttribute("href", "/learn/foundations/git/commits");
    expect(screen.getByRole("link", { name: "Recipe b" })).toHaveAttribute(
      "href",
      "/git/b",
    );
  });
});
