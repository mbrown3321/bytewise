import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import Home from "./page";

it("renders a top-level heading", () => {
  render(<Home />);
  expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
});

it("introduces both tracks", () => {
  render(<Home />);
  expect(
    screen.getByRole("heading", { level: 3, name: "Foundations" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { level: 3, name: "CS for Working Devs" }),
  ).toBeInTheDocument();
});

it("links the call to action to the tracks section", () => {
  render(<Home />);
  expect(
    screen.getByRole("link", { name: "Explore the tracks" }),
  ).toHaveAttribute("href", "#tracks");
  expect(document.getElementById("tracks")).toBeInTheDocument();
});
