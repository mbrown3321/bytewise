import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { LessonSummary, Module, Track } from "@/lib/content/loader";
import { LessonPage } from "./lesson-page";

const lessonNamed = (slug: string, title: string): LessonSummary => ({
  id: slug,
  slug,
  trackSlug: "foundations",
  moduleSlug: "basics",
  title,
  summary: `About ${title}.`,
  minutes: 7,
  file: `basics/${slug}.mdx`,
});

const first = lessonNamed("what-is-a-program", "What is a program?");
const second = lessonNamed("variables", "Variables");
const third = lessonNamed("loops", "Loops");

const basics: Module = {
  slug: "basics",
  trackSlug: "foundations",
  title: "Basics",
  description: "The first steps.",
  lessons: [first, second, third],
};

const foundations: Track = {
  slug: "foundations",
  title: "Foundations",
  description: "Start from zero.",
  audience: "Beginners",
  modules: [basics],
};

function renderLesson(adjacent: {
  previous?: LessonSummary;
  next?: LessonSummary;
}) {
  render(
    <LessonPage track={foundations} mod={basics} lesson={second} {...adjacent}>
      <p>Lesson body</p>
    </LessonPage>,
  );
}

describe("LessonPage", () => {
  it("shows the title, summary, reading time, and body", () => {
    renderLesson({});
    expect(
      screen.getByRole("heading", { level: 1, name: "Variables" }),
    ).toBeInTheDocument();
    expect(screen.getByText("About Variables.")).toBeInTheDocument();
    expect(screen.getByText("7 min read")).toBeInTheDocument();
    expect(screen.getByText("Lesson body")).toBeInTheDocument();
  });

  it("links up to the module, track, and all tracks", () => {
    renderLesson({});
    const crumbs = within(
      screen.getByRole("navigation", { name: "Breadcrumb" }),
    );
    expect(
      crumbs
        .getAllByRole("link")
        .map((a) => [a.textContent, a.getAttribute("href")]),
    ).toEqual([
      ["Tracks", "/learn"],
      ["Foundations", "/learn/foundations"],
      ["Basics", "/learn/foundations/basics"],
    ]);
  });

  it("links to the previous and next lessons", () => {
    renderLesson({ previous: first, next: third });
    const pager = within(screen.getByRole("navigation", { name: "Lessons" }));
    expect(
      pager.getByRole("link", { name: /Previous.*What is a program\?/ }),
    ).toHaveAttribute("href", "/learn/foundations/basics/what-is-a-program");
    expect(pager.getByRole("link", { name: /Next.*Loops/ })).toHaveAttribute(
      "href",
      "/learn/foundations/basics/loops",
    );
  });

  it("shows only the links that exist", () => {
    renderLesson({ next: third });
    const pager = within(screen.getByRole("navigation", { name: "Lessons" }));
    expect(pager.getAllByRole("link")).toHaveLength(1);
    expect(pager.queryByText("Previous")).not.toBeInTheDocument();
  });

  it("shows the progress slot after the body", () => {
    render(
      <LessonPage
        track={foundations}
        mod={basics}
        lesson={second}
        progress={<button type="button">Mark complete</button>}
      >
        <p>Lesson body</p>
      </LessonPage>,
    );
    expect(
      screen.getByRole("button", { name: "Mark complete" }),
    ).toBeInTheDocument();
  });

  it("leaves out the lesson navigation for a lesson on its own", () => {
    renderLesson({});
    expect(
      screen.queryByRole("navigation", { name: "Lessons" }),
    ).not.toBeInTheDocument();
  });
});
