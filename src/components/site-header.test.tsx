import { render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SiteHeader } from "./site-header";

// UserMenu is an async Server Component, which Vitest can't render. Keep it
// suspended so the header shows its fallback.
vi.mock("@/components/auth/user-menu", () => ({
  UserMenu: () => {
    throw new Promise(() => {});
  },
}));

it("links the wordmark home", () => {
  render(<SiteHeader />);
  expect(screen.getByRole("link", { name: "bytewise" })).toHaveAttribute(
    "href",
    "/",
  );
});

it("has a main navigation with a link to the tracks", () => {
  render(<SiteHeader />);
  const nav = screen.getByRole("navigation", { name: "Main" });
  const link = within(nav).getByRole("link", { name: "Tracks" });
  expect(link).toHaveAttribute("href", "/learn");
});

it("links to the weekly leaderboard", () => {
  render(<SiteHeader />);
  const nav = screen.getByRole("navigation", { name: "Main" });
  const link = within(nav).getByRole("link", { name: "Leaderboard" });
  expect(link).toHaveAttribute("href", "/leaderboard");
});

it("links to the git recipes", () => {
  render(<SiteHeader />);
  const nav = screen.getByRole("navigation", { name: "Main" });
  const link = within(nav).getByRole("link", { name: "Git recipes" });
  expect(link).toHaveAttribute("href", "/git");
});

it("links to sign in while the user menu loads", () => {
  render(<SiteHeader />);
  expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    "/login",
  );
});
