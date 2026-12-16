import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { LeaderboardView } from "./leaderboard-view";

const entries = [
  {
    rank: 1,
    username: "ada-1815",
    display_name: "Ada Lovelace",
    weekly_xp: 1250,
  },
  { rank: 2, username: "alan-1912", display_name: null, weekly_xp: 300 },
  { rank: 2, username: "grace-1906", display_name: "Grace", weekly_xp: 300 },
];

// A Wednesday evening, 4 days and some hours before Monday 00:00 UTC.
const now = new Date("2026-12-16T18:00:00Z");

const rows = () => screen.getAllByRole("row").slice(1);

it("ranks readers, linking each name to their profile", () => {
  render(<LeaderboardView entries={entries} viewer={null} now={now} />);
  expect(rows().map((row) => row.textContent)).toEqual([
    "1Ada Lovelace1,250",
    "2alan-1912300",
    "2Grace300",
  ]);
  expect(screen.getByRole("link", { name: "Ada Lovelace" })).toHaveAttribute(
    "href",
    "/u/ada-1815",
  );
  // Without a display name, the username stands in.
  expect(screen.getByRole("link", { name: "alan-1912" })).toHaveAttribute(
    "href",
    "/u/alan-1912",
  );
});

it("says when the week resets", () => {
  render(<LeaderboardView entries={entries} viewer={null} now={now} />);
  expect(
    screen.getByText(/resets every Monday at 00:00 UTC, in 4 days\./),
  ).toBeInTheDocument();
});

it("highlights the signed-in reader", () => {
  render(
    <LeaderboardView
      entries={entries}
      viewer={{ username: "grace-1906", optedIn: true }}
      now={now}
    />,
  );
  const [, , grace] = rows();
  expect(grace).toHaveAttribute("aria-current", "true");
  expect(within(grace).getByText("(you)")).toBeInTheDocument();
  expect(rows()[0]).not.toHaveAttribute("aria-current");
  expect(
    screen.queryByText(/turn on the leaderboard/i),
  ).not.toBeInTheDocument();
  expect(screen.queryByText(/earn XP/i)).not.toBeInTheDocument();
});

it("asks signed-out readers to sign in and opt in", () => {
  render(<LeaderboardView entries={entries} viewer={null} now={now} />);
  expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    "/login?next=%2Fleaderboard",
  );
  expect(screen.queryByText("(you)")).not.toBeInTheDocument();
});

it("points readers who haven't opted in to the setting", () => {
  render(
    <LeaderboardView
      entries={entries}
      viewer={{ username: "linus-1969", optedIn: false }}
      now={now}
    />,
  );
  expect(screen.getByText(/not on the leaderboard/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute(
    "href",
    "/settings",
  );
});

it("tells opted-in readers without XP this week how to get on", () => {
  render(
    <LeaderboardView
      entries={entries}
      viewer={{ username: "linus-1969", optedIn: true }}
      now={now}
    />,
  );
  expect(
    screen.getByText("You'll appear here once you earn XP this week."),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Settings" }),
  ).not.toBeInTheDocument();
});

it("tells opted-in readers below a full board they're not in the top 50", () => {
  const full = Array.from({ length: 50 }, (_, i) => ({
    rank: i + 1,
    username: `reader-${i}`,
    display_name: null,
    weekly_xp: 1000 - i,
  }));
  render(
    <LeaderboardView
      entries={full}
      viewer={{ username: "linus-1969", optedIn: true }}
      now={now}
    />,
  );
  expect(
    screen.getByText(
      "You're not in this week's top 50 yet. Earn XP to climb in.",
    ),
  ).toBeInTheDocument();
});

it("says when no one has earned XP yet this week", () => {
  render(<LeaderboardView entries={[]} viewer={null} now={now} />);
  expect(
    screen.getByText("No one is on the leaderboard yet this week."),
  ).toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
});
