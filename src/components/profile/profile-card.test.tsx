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

it("shows the display name, username, and join date", () => {
  render(<ProfileCard profile={profile} />);
  expect(
    screen.getByRole("heading", { level: 1, name: "Ada Lovelace" }),
  ).toBeInTheDocument();
  expect(screen.getByText(/@ada-1815 · Joined December 2026/)).toBeInTheDocument();
});

it("falls back to the username without a display name", () => {
  render(<ProfileCard profile={{ ...profile, display_name: null }} />);
  expect(
    screen.getByRole("heading", { level: 1, name: "ada-1815" }),
  ).toBeInTheDocument();
});

it("shows the avatar when there is one", () => {
  const { container } = render(
    <ProfileCard
      profile={{ ...profile, avatar_url: "https://example.com/a.png" }}
    />,
  );
  expect(container.querySelector("img")).toHaveAttribute(
    "src",
    "https://example.com/a.png",
  );
});

it("shows total XP in the stats", () => {
  render(<ProfileCard profile={profile} />);
  expect(screen.getByRole("heading", { name: "Stats" })).toBeInTheDocument();
  expect(screen.getByText("XP").nextElementSibling).toHaveTextContent("1,250");
});
