import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { BadgeToast } from "./badge-toast";

it("shows nothing for badges earned before the page loaded", () => {
  const { rerender } = render(<BadgeToast earnedIds={["first-steps"]} />);
  rerender(<BadgeToast earnedIds={["first-steps"]} />);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("announces a new badge until it's dismissed", () => {
  const { rerender } = render(<BadgeToast earnedIds={["first-steps"]} />);
  rerender(<BadgeToast earnedIds={["first-steps", "hello-world"]} />);
  const toast = screen.getByRole("status");
  expect(toast).toHaveTextContent("Badge unlocked");
  expect(toast).toHaveTextContent("Hello World");
  expect(toast).not.toHaveTextContent("First Steps");

  fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(toast).toBeEmptyDOMElement();
  rerender(<BadgeToast earnedIds={["hello-world", "first-steps"]} />);
  expect(toast).toBeEmptyDOMElement();
});

it("announces several badges together, including ones earned later", () => {
  const { rerender } = render(<BadgeToast earnedIds={[]} />);
  rerender(<BadgeToast earnedIds={["first-steps", "hello-world"]} />);
  rerender(
    <BadgeToast earnedIds={["first-steps", "hello-world", "module-master"]} />,
  );
  expect(screen.getByRole("status")).toHaveTextContent("Badges unlocked");
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
});

it("ignores a badge this version of the site doesn't know", () => {
  const { rerender } = render(<BadgeToast earnedIds={[]} />);
  rerender(<BadgeToast earnedIds={["from-the-future"]} />);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("doesn't count another user's badges as new", () => {
  const { rerender } = render(<BadgeToast key="a" earnedIds={[]} />);
  rerender(<BadgeToast key="b" earnedIds={["first-steps"]} />);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("still announces a badge after a failed load", () => {
  const { rerender } = render(<BadgeToast earnedIds={[]} />);
  rerender(<BadgeToast earnedIds={null} />);
  rerender(<BadgeToast earnedIds={["first-steps"]} />);
  expect(screen.getByRole("status")).toHaveTextContent("First Steps");
  rerender(<BadgeToast earnedIds={null} />);
  expect(screen.getByRole("status")).toHaveTextContent("First Steps");
});

it("doesn't announce old badges when the first load failed", () => {
  const { rerender } = render(<BadgeToast earnedIds={null} />);
  rerender(<BadgeToast earnedIds={["first-steps"]} />);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});
