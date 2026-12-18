import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { SiteFooter } from "./site-footer";

it("links to the git recipes, the weekly leaderboard and the source", () => {
  render(<SiteFooter />);
  expect(screen.getByRole("link", { name: "Git recipes" })).toHaveAttribute(
    "href",
    "/git",
  );
  expect(
    screen.getByRole("link", { name: "Weekly leaderboard" }),
  ).toHaveAttribute("href", "/leaderboard");
  expect(
    screen.getByRole("link", { name: "Source on GitHub" }),
  ).toHaveAttribute("href", "https://github.com/mbrown3321/bytewise");
});
