import { beforeEach, describe, expect, it, vi } from "vitest";
import { awardBadges } from "./award";

const lesson = (moduleSlug: string, slug: string) => ({
  trackSlug: "t",
  moduleSlug,
  slug,
});

vi.mock("@/lib/content/loader", () => ({
  getTracks: () => [
    {
      modules: [
        { lessons: [] },
        { lessons: [lesson("m", "one"), lesson("m", "two")] },
      ],
    },
  ],
}));

let lessons: string[];
let exercises: number;
let saved: string[];
let streakError: { message: string } | null;
const upsert = vi.fn(
  async (): Promise<{ error: { message: string } | null }> => ({ error: null }),
);

const supabase = {
  from: (table: string) =>
    table === "user_achievements"
      ? {
          upsert,
          select: () => ({
            eq: async () => ({
              data: saved.map((id) => ({ achievement_id: id })),
              error: null,
            }),
          }),
        }
      : {
          select: () => ({
            eq: () => ({
              eq: async (_column: string, reason: string) =>
                reason === "lesson_completed"
                  ? {
                      data: lessons.map((slug) => ({
                        track_slug: "t",
                        module_slug: "m",
                        lesson_slug: slug,
                      })),
                      error: null,
                    }
                  : { count: exercises, error: null },
            }),
          }),
        },
  rpc: () => ({
    single: async () => ({ data: { longest_streak: 1 }, error: streakError }),
  }),
} as unknown as Parameters<typeof awardBadges>[0];

const expectSaved = (...ids: string[]) =>
  expect(upsert).toHaveBeenCalledExactlyOnceWith(
    ids.map((id) => ({ achievement_id: id })),
    { onConflict: "user_id,achievement_id", ignoreDuplicates: true },
  );

beforeEach(() => {
  vi.clearAllMocks();
  lessons = [];
  exercises = 0;
  saved = [];
  streakError = null;
});

describe("awardBadges", () => {
  it("saves nothing when no badge is earned, even with an empty module", async () => {
    await awardBadges(supabase, "user-1");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("saves earned badges", async () => {
    lessons = ["one"];
    exercises = 1;
    await awardBadges(supabase, "user-1");
    expectSaved("first-steps", "hello-world");
  });

  it("saves only badges the user doesn't have yet", async () => {
    lessons = ["one"];
    saved = ["first-steps"];
    await awardBadges(supabase, "user-1");
    expect(upsert).not.toHaveBeenCalled();

    exercises = 1;
    await awardBadges(supabase, "user-1");
    expectSaved("hello-world");
  });

  it("counts a module once all its lessons are completed", async () => {
    lessons = ["one", "two"];
    await awardBadges(supabase, "user-1");
    expectSaved("first-steps", "module-master");
  });

  it("logs a failed load or save instead of throwing", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    lessons = ["one"];
    streakError = { message: "boom" };
    await awardBadges(supabase, "user-1");
    expect(upsert).not.toHaveBeenCalled();

    streakError = null;
    upsert.mockResolvedValueOnce({ error: { message: "boom" } });
    await awardBadges(supabase, "user-1");
    expect(log).toHaveBeenCalledTimes(2);
  });
});
