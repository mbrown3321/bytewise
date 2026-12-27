import type { LessonSummary, Track } from "@/lib/content/loader";
import {
  completedLessons,
  isCompleted,
  type Progress,
  progressOf,
} from "./progress";

// What the dashboard shows, worked out from the curriculum and the user's
// lesson completions. Like the rest of progress, rows for lessons that are no
// longer in the curriculum are ignored.

export type ActivityRow = {
  lesson_id: string;
  /** Marked not complete since. The lesson still counts as started. */
  undone: boolean;
  updated_at: string;
};

export type StartedTrack = {
  track: Pick<Track, "slug" | "title">;
  progress: Progress;
  /** The first unfinished lesson in curriculum order; null once all are done. */
  next: LessonSummary | null;
};

export type RecentLesson = {
  lesson: LessonSummary;
  completed: boolean;
};

export type Dashboard = {
  overall: Progress;
  tracks: StartedTrack[];
  recent: RecentLesson[];
};

export const RECENT_LIMIT = 5;

export function buildDashboard(
  tracks: readonly Track[],
  rows: readonly ActivityRow[],
): Dashboard {
  const completed = completedLessons(rows.filter((row) => !row.undone));
  const trackLessons = new Map(
    tracks.map((track) => [
      track.slug,
      track.modules.flatMap((mod) => mod.lessons),
    ]),
  );
  const lessons = new Map(
    [...trackLessons.values()]
      .flat()
      .map((lesson): [string, LessonSummary] => [lesson.id, lesson]),
  );

  const known = rows.flatMap((row) => {
    const lesson = lessons.get(row.lesson_id);
    return lesson ? [{ row, lesson }] : [];
  });
  const startedTracks = new Set(known.map(({ lesson }) => lesson.trackSlug));

  return {
    overall: progressOf([...lessons.values()], completed),
    tracks: tracks
      .filter((track) => startedTracks.has(track.slug))
      .map((track) => {
        const own = trackLessons.get(track.slug) ?? [];
        return {
          track: { slug: track.slug, title: track.title },
          progress: progressOf(own, completed),
          next: own.find((lesson) => !isCompleted(lesson, completed)) ?? null,
        };
      }),
    recent: known
      .toSorted((a, b) => b.row.updated_at.localeCompare(a.row.updated_at))
      .slice(0, RECENT_LIMIT)
      .map(({ row, lesson }) => ({
        lesson,
        completed: !row.undone,
      })),
  };
}
