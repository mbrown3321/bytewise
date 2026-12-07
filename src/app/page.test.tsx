import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { getTracks } from "@/lib/content/loader";
import Home from "./page";

it("renders a top-level heading", () => {
  render(<Home />);
  expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
});

it("shows every curriculum track, linked to its page", () => {
  render(<Home />);
  const cards = screen.getAllByRole("article");
  const tracks = getTracks();
  expect(cards).toHaveLength(tracks.length);
  tracks.forEach((track, i) => {
    const card = within(cards[i]);
    expect(card.getByRole("link", { name: track.title })).toHaveAttribute(
      "href",
      `/learn/${track.slug}`,
    );
    expect(card.getByText(track.audience)).toBeInTheDocument();
    expect(card.getByText(track.description)).toBeInTheDocument();
    expect(
      card.queryAllByRole("listitem").map((item) => item.textContent),
    ).toEqual(track.modules.map((mod) => mod.title));
  });
});

it("links the call to action to the tracks section", () => {
  render(<Home />);
  expect(
    screen.getByRole("link", { name: "Explore the tracks" }),
  ).toHaveAttribute("href", "#tracks");
  expect(document.getElementById("tracks")).toBeInTheDocument();
});
