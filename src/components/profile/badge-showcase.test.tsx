import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { BADGES } from "@/achievements/badges";
import { BadgeShowcase } from "./badge-showcase";

it("shows when an earned badge was earned", () => {
  render(
    <BadgeShowcase
      earned={[{ achievement_id: "first-steps", earned_on: "2026-12-08" }]}
    />,
  );
  const badge = screen
    .getByRole("heading", { name: "First Steps" })
    .closest("li")!;
  expect(badge).toHaveTextContent("Earned Dec 8, 2026");
});

it("shows every other badge as locked, with a hint", () => {
  render(
    <BadgeShowcase
      earned={[{ achievement_id: "first-steps", earned_on: "2026-12-08" }]}
    />,
  );
  expect(screen.getAllByRole("heading", { name: /\(locked\)$/ })).toHaveLength(
    BADGES.length - 1,
  );
  const badge = screen
    .getByRole("heading", { name: "Week Warrior (locked)" })
    .closest("li")!;
  expect(within(badge).getByText("Reach a 7-day streak.")).toBeInTheDocument();
  expect(badge).not.toHaveTextContent("Earned");
});

it("ignores a saved badge that no longer exists", () => {
  render(
    <BadgeShowcase
      earned={[{ achievement_id: "retired", earned_on: "2026-12-08" }]}
    />,
  );
  expect(screen.getAllByRole("listitem")).toHaveLength(BADGES.length);
  expect(screen.queryByText(/Earned/)).not.toBeInTheDocument();
});
