import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Module, Track } from "@/lib/content/loader";
import { ModuleIndex, TrackIndex, TracksIndex } from "./curriculum-index";

const basics: Module = {
  slug: "basics",
  trackSlug: "foundations",
  title: "Basics",
  description: "The first steps.",
  lessons: [
    {
      id: "what-is-a-program",
      slug: "what-is-a-program",
      trackSlug: "foundations",
      moduleSlug: "basics",
      title: "What is a program?",
      summary: "Instructions a computer follows.",
      minutes: 8,
      file: "basics/program.mdx",
    },
    {
      id: "variables",
      slug: "variables",
      trackSlug: "foundations",
      moduleSlug: "basics",
      title: "Variables",
      summary: "Naming values.",
      minutes: 12,
      file: "basics/variables.mdx",
    },
  ],
};

const foundations: Track = {
  slug: "foundations",
  title: "Foundations",
  description: "Start from zero.",
  audience: "For complete beginners",
  modules: [basics],
};

const empty: Track = {
  ...foundations,
  slug: "empty",
  title: "Empty",
  modules: [],
};

describe("TracksIndex", () => {
  it("links each track with its audience and module count", () => {
    render(<TracksIndex tracks={[foundations, empty]} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Tracks" }),
    ).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Foundations/ });
    expect(link).toHaveAttribute("href", "/learn/foundations");
    expect(link).toHaveTextContent("For complete beginners");
    expect(link).toHaveTextContent("1 module");
    expect(screen.getByRole("link", { name: /Empty/ })).toHaveTextContent(
      "0 modules",
    );
  });

  it("says when there are no tracks yet", () => {
    render(<TracksIndex tracks={[]} />);
    expect(screen.getByText(/Tracks are on the way/)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});

describe("TrackIndex", () => {
  it("lists the track's modules with lesson counts", () => {
    render(<TrackIndex track={foundations} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Foundations" }),
    ).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Basics/ });
    expect(link).toHaveAttribute("href", "/learn/foundations/basics");
    expect(link).toHaveTextContent("2 lessons");
  });

  it("links back to all tracks", () => {
    render(<TrackIndex track={foundations} />);
    const crumbs = within(
      screen.getByRole("navigation", { name: "Breadcrumb" }),
    );
    expect(crumbs.getByRole("link", { name: "Tracks" })).toHaveAttribute(
      "href",
      "/learn",
    );
  });

  it("says when the track has no modules yet", () => {
    render(<TrackIndex track={empty} />);
    expect(screen.getByText(/Modules .* are on the way/)).toBeInTheDocument();
  });
});

describe("ModuleIndex", () => {
  it("lists lessons in order, linking to each lesson page", () => {
    render(<ModuleIndex track={foundations} mod={basics} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Basics" }),
    ).toBeInTheDocument();
    const lessons = within(
      screen.getByRole("list", { name: "Lessons" }),
    ).getAllByRole("link");
    expect(lessons.map((a) => a.getAttribute("href"))).toEqual([
      "/learn/foundations/basics/what-is-a-program",
      "/learn/foundations/basics/variables",
    ]);
    expect(lessons[0]).toHaveTextContent("8 min");
  });

  it("links back to the track and all tracks", () => {
    render(<ModuleIndex track={foundations} mod={basics} />);
    const crumbs = within(
      screen.getByRole("navigation", { name: "Breadcrumb" }),
    );
    expect(
      crumbs.getAllByRole("link").map((a) => a.getAttribute("href")),
    ).toEqual(["/learn", "/learn/foundations"]);
  });

  it("renders a progress slot on each item", () => {
    render(
      <ModuleIndex
        track={foundations}
        mod={basics}
        progress={(lesson) => <span>slot:{lesson.slug}</span>}
      />,
    );
    const lessons = within(
      screen.getByRole("list", { name: "Lessons" }),
    ).getAllByRole("link");
    expect(lessons[0]).toHaveTextContent("slot:what-is-a-program");
    expect(lessons[1]).toHaveTextContent("slot:variables");
  });

  it("says when the module has no lessons yet", () => {
    render(
      <ModuleIndex track={foundations} mod={{ ...basics, lessons: [] }} />,
    );
    expect(screen.getByText(/Lessons .* are on the way/)).toBeInTheDocument();
  });
});
