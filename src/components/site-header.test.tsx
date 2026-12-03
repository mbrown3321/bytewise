import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { SiteHeader } from "./site-header";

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
  expect(nav).toContainElement(screen.getByRole("link", { name: "Tracks" }));
});
