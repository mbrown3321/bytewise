import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { LogOutButton } from "./log-out-button";

it("posts a plain form, so logging out loads a new page", () => {
  render(<LogOutButton />);
  const form = screen.getByRole("button", { name: "Log out" }).closest("form");
  expect(form).toHaveAttribute("action", "/auth/logout");
  expect(form).toHaveAttribute("method", "post");
});

it("deletes the drafts in this tab", () => {
  sessionStorage.setItem("bytewise:draft:l/ex/python", "x = 1");
  render(<LogOutButton />);
  const form = screen.getByRole("button", { name: "Log out" }).closest("form")!;
  // jsdom can't submit forms.
  form.addEventListener("submit", (event) => event.preventDefault());
  fireEvent.submit(form);
  expect(sessionStorage).toHaveLength(0);
});
