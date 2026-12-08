import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { AccountMenu } from "./account-menu";

const button = () => screen.getByRole("button", { name: "Menu" });
const expectOpen = (open: boolean) =>
  expect(button()).toHaveAttribute("aria-expanded", String(open));

beforeEach(() => {
  render(
    <AccountMenu>
      <a href="#settings">Settings</a>
    </AccountMenu>,
  );
  expectOpen(false);
  fireEvent.click(button());
  expectOpen(true);
});

it("closes with the button", () => {
  fireEvent.click(button());
  expectOpen(false);
});

it("closes when a link is followed", () => {
  fireEvent.click(screen.getByRole("link", { name: "Settings" }));
  expectOpen(false);
});

it("closes on Escape and returns focus to the button", () => {
  fireEvent.keyDown(document, { key: "Escape" });
  expectOpen(false);
  expect(button()).toHaveFocus();
});

it("closes on a press outside, but not inside", () => {
  fireEvent.pointerDown(screen.getByRole("link", { name: "Settings" }));
  expectOpen(true);
  fireEvent.pointerDown(document.body);
  expectOpen(false);
});
