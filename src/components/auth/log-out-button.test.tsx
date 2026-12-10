import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { LogOutButton } from "./log-out-button";

it("posts a plain form, so logging out loads a new page", () => {
  render(<LogOutButton />);
  const form = screen.getByRole("button", { name: "Log out" }).closest("form");
  expect(form).toHaveAttribute("action", "/auth/logout");
  expect(form).toHaveAttribute("method", "post");
});
