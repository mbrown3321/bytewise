import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ProfileCard } from "./profile-card";

const profile = {
  username: "ada-1815",
  display_name: "Ada Lovelace",
  avatar_url: null,
  created_at: "2026-12-04T12:00:00Z",
  xp: 1250,
};

const activity = {
  today: "2026-12-07",
  current_streak: 1,
  longest_streak: 12,
  xp_by_day: { "2026-12-07": 70, "2026-11-30": 50 },
};

it("shows the display name, username, and join date", () => {
  render(<ProfileCard profile={profile} activity={activity} badges={[]} />);
  expect(
    screen.getByRole("heading", { level: 1, name: "Ada Lovelace" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/@ada-1815 · Joined December 2026/),
  ).toBeInTheDocument();
});

it("falls back to the username without a display name", () => {
  render(
    <ProfileCard
      profile={{ ...profile, display_name: null }}
      activity={activity}
      badges={[]}
    />,
  );
  expect(
    screen.getByRole("heading", { level: 1, name: "ada-1815" }),
  ).toBeInTheDocument();
});

it("shows the avatar when there is one", () => {
  const { container } = render(
    <ProfileCard
      profile={{ ...profile, avatar_url: "https://example.com/a.png" }}
      activity={activity}
      badges={[]}
    />,
  );
  expect(container.querySelector("img")).toHaveAttribute(
    "src",
    "https://example.com/a.png",
  );
});

it("shows total XP and streaks", () => {
  render(<ProfileCard profile={profile} activity={activity} badges={[]} />);
  expect(screen.getByRole("heading", { name: "Stats" })).toBeInTheDocument();
  expect(screen.getByText("XP").nextElementSibling).toHaveTextContent("1,250");
  expect(
    screen.getByText("Current streak").nextElementSibling,
  ).toHaveTextContent(/^1 day$/);
  expect(
    screen.getByText("Longest streak").nextElementSibling,
  ).toHaveTextContent("12 days");
});

it("shows the activity heatmap", () => {
  render(<ProfileCard profile={profile} activity={activity} badges={[]} />);
  expect(
    screen.getByRole("img", { name: "Active on 2 days in the last 53 weeks" }),
  ).toBeInTheDocument();
  expect(screen.getByTitle("70 XP on Dec 7, 2026")).toBeInTheDocument();
});
