import { describe, expect, it } from "vitest";
import type { LessonSummary, Module, Track } from "./loader";
import { adjacentLessons } from "./navigation";

function lessonIn(moduleSlug: string, slug: string): LessonSummary {
  return {
    id: slug,
    slug,
    trackSlug: "t",
    moduleSlug,
    title: slug,
    summary: "",
    minutes: 5,
    file: `${moduleSlug}/${slug}.mdx`,
  };
}

function moduleWith(slug: string, lessonSlugs: string[]): Module {
  return {
    slug,
    trackSlug: "t",
    title: slug,
    description: "",
    lessons: lessonSlugs.map((l) => lessonIn(slug, l)),
  };
}

// Module "b" has no lessons, and "c" reuses a lesson slug from "a".
const track: Track = {
  slug: "t",
  title: "T",
  description: "",
  audience: "",
  modules: [
    moduleWith("a", ["one", "two"]),
    moduleWith("b", []),
    moduleWith("c", ["one", "three"]),
  ],
};

const slugsOf = ({ previous, next }: ReturnType<typeof adjacentLessons>) => [
  previous && `${previous.moduleSlug}/${previous.slug}`,
  next && `${next.moduleSlug}/${next.slug}`,
];

describe("adjacentLessons", () => {
  it("links neighbours within a module", () => {
    expect(
      slugsOf(adjacentLessons(track, { moduleSlug: "c", slug: "one" })),
    ).toEqual(["a/two", "c/three"]);
  });

  it("crosses module boundaries, skipping empty modules", () => {
    expect(
      slugsOf(adjacentLessons(track, { moduleSlug: "a", slug: "two" })),
    ).toEqual(["a/one", "c/one"]);
  });

  it("stops at the ends of the track", () => {
    expect(
      slugsOf(adjacentLessons(track, { moduleSlug: "a", slug: "one" })),
    ).toEqual([undefined, "a/two"]);
    expect(
      slugsOf(adjacentLessons(track, { moduleSlug: "c", slug: "three" })),
    ).toEqual(["c/one", undefined]);
  });

  it("returns nothing for a lesson outside the track", () => {
    expect(adjacentLessons(track, { moduleSlug: "b", slug: "one" })).toEqual(
      {},
    );
  });
});
