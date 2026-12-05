import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProgressBar, SignInToSaveProgress } from "./progress-display";

describe("ProgressBar", () => {
  it("exposes the percentage and count", () => {
    render(
      <ProgressBar progress={{ done: 1, total: 3 }} label="Basics progress" />,
    );
    const bar = screen.getByRole("progressbar", { name: "Basics progress" });
    expect(bar).toHaveAttribute("aria-valuenow", "33");
    expect(bar).toHaveAttribute("aria-valuetext", "1 of 3 lessons complete");
    expect(screen.getByText("1/3")).toBeInTheDocument();
  });
});

describe("SignInToSaveProgress", () => {
  it("links to login and back to the lesson", () => {
    render(<SignInToSaveProgress from="/learn/foundations/basics/loops" />);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login?next=%2Flearn%2Ffoundations%2Fbasics%2Floops",
    );
  });
});
