import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { matches, RecipeSearch, type RecipeGroup } from "./recipe-search";

const groups: RecipeGroup[] = [
  {
    slug: "undo",
    title: "Undo",
    recipes: [
      {
        slug: "undo-last-commit",
        title: "Undo my last commit",
        summary: "Keep the changes.",
        safety: "rewrites-local-history",
      },
      {
        slug: "unstage-a-file",
        title: "Unstage a file",
        summary: "Take it out of the next commit.",
        safety: "safe",
      },
    ],
  },
  {
    slug: "branches",
    title: "Branches",
    recipes: [
      {
        slug: "rename-a-branch",
        title: "Rename a branch",
        summary: "Give it a better name.",
        safety: "safe",
      },
    ],
  },
];

describe("matches", () => {
  const recipe = groups[0].recipes[0];

  it("matches every word anywhere in the title or summary, ignoring case", () => {
    expect(matches(recipe, "")).toBe(true);
    expect(matches(recipe, "  UNDO   changes ")).toBe(true);
    expect(matches(recipe, "commit undo")).toBe(true);
    expect(matches(recipe, "undo branch")).toBe(false);
  });
});

describe("RecipeSearch", () => {
  it("lists every recipe under its category, linked to its page", () => {
    render(<RecipeSearch groups={groups} />);
    const undo = screen.getByRole("region", { name: "Undo" });
    expect(within(undo).getAllByRole("link")).toHaveLength(2);
    expect(
      screen.getByRole("link", { name: /Rename a branch/ }),
    ).toHaveAttribute("href", "/git/rename-a-branch");
    expect(screen.getAllByText("Safe")).toHaveLength(2);
  });

  const search = (query: string) =>
    fireEvent.change(
      screen.getByRole("searchbox", { name: "Search recipes" }),
      {
        target: { value: query },
      },
    );

  it("filters as you type and hides empty categories", () => {
    render(<RecipeSearch groups={groups} />);
    search("next commit");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: /Unstage a file/ })).toBeVisible();
    expect(
      screen.queryByRole("region", { name: "Branches" }),
    ).not.toBeInTheDocument();
  });

  it("says so when nothing matches", () => {
    render(<RecipeSearch groups={groups} />);
    search("rebase");
    expect(screen.getByRole("status")).toHaveTextContent(
      "No recipes match “rebase”.",
    );
  });
});
