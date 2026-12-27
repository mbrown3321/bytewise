import { describe, expect, it } from "vitest";
import type { LessonSummary, Track } from "@/lib/content/loader";
import { type ActivityRow, buildDashboard, RECENT_LIMIT } from "./dashboard";

const lesson = (
  trackSlug: string,
  moduleSlug: string,
  slug: string,
): LessonSummary => ({
  id: slug,
  trackSlug,
  moduleSlug,
  slug,
  title: `${moduleSlug}/${slug}`,
  summary: "",
  minutes: 5,
  file: `${slug}.mdx`,
});

const track = (slug: string, modules: Record<string, string[]>): Track => ({
  slug,
  title: slug,
  description: "",
  audience: "",
  modules: Object.entries(modules).map(([mod, lessons]) => ({
    slug: mod,
    trackSlug: slug,
    title: mod,
    description: "",
    lessons: lessons.map((l) => lesson(slug, mod, l)),
  })),
});

const tracks = [
  track("foundations", { basics: ["a", "b"], loops: ["c"] }),
  track("cs", { bigo: ["d", "e"] }),
];

let clock = 0;
const row = (lesson_id: string, undone = false): ActivityRow => ({
  lesson_id,
  undone,
  updated_at: new Date(Date.UTC(2026, 0, 1, 0, clock++)).toISOString(),
});

describe("buildDashboard", () => {
  it("is empty with no progress", () => {
    expect(buildDashboard(tracks, [])).toEqual({
      overall: { done: 0, total: 5 },
      tracks: [],
      recent: [],
    });
  });

  it("shows the first unfinished lesson in each started track", () => {
    const { tracks: started, overall } = buildDashboard(tracks, [
      row("a"),
      row("c"),
    ]);
    expect(overall).toEqual({ done: 2, total: 5 });
    expect(started).toHaveLength(1);
    expect(started[0].track.slug).toBe("foundations");
    expect(started[0].progress).toEqual({ done: 2, total: 3 });
    expect(started[0].next?.title).toBe("basics/b");
  });

  it("counts a lesson marked not complete as starting its track", () => {
    const { tracks: started } = buildDashboard(tracks, [row("e", true)]);
    expect(started.map((t) => t.track.slug)).toEqual(["cs"]);
    expect(started[0].next?.title).toBe("bigo/d");
  });

  it("has no next lesson once a track is complete", () => {
    const { tracks: started } = buildDashboard(tracks, [row("d"), row("e")]);
    expect(started[0].next).toBeNull();
  });

  it("ignores rows for lessons not in the curriculum", () => {
    const dashboard = buildDashboard(tracks, [row("gone"), row("removed")]);
    expect(dashboard.tracks).toEqual([]);
    expect(dashboard.recent).toEqual([]);
    expect(dashboard.overall.done).toBe(0);
  });

  it("lists recent lessons newest first, up to the limit", () => {
    const rows = [
      row("a"),
      row("b", true),
      row("c"),
      row("d"),
      row("e"),
      row("gone"),
    ];
    const { recent } = buildDashboard(tracks, rows);
    expect(recent).toHaveLength(RECENT_LIMIT);
    expect(recent.map((r) => r.lesson.title)).toEqual([
      "bigo/e",
      "bigo/d",
      "loops/c",
      "basics/b",
      "basics/a",
    ]);
    expect(recent[3].completed).toBe(false);
    expect(recent[0].completed).toBe(true);
  });
});
