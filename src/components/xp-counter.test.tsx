import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { XpCounter } from "./xp-counter";

it("shows the total without a gain at first", () => {
  render(<XpCounter total={1250} />);
  expect(screen.getByText("1,250 XP")).toBeInTheDocument();
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("announces a gain until its animation ends", () => {
  const { rerender } = render(<XpCounter total={50} />);
  rerender(<XpCounter total={120} />);
  expect(screen.getByText("120 XP")).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("+70 XP");

  // jsdom has no AnimationEvent, so React listens for the prefixed name.
  fireEvent(
    screen.getByText("+70 XP"),
    new Event("webkitAnimationEnd", { bubbles: true }),
  );
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("shows nothing when a refresh leaves the total unchanged", () => {
  const { rerender } = render(<XpCounter total={50} />);
  rerender(<XpCounter total={50} />);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("doesn't count another user's total as a gain", () => {
  const { rerender } = render(<XpCounter key="a" total={50} />);
  rerender(<XpCounter key="b" total={500} />);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});
