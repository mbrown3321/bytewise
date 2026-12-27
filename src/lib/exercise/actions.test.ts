import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import type { ExerciseItem } from "@/lib/content/lesson-plugins";
import type { AttemptInput } from "./attempts";
import { testsHash } from "./tests-hash";

const TESTS = {
  python: [
    { name: "a", code: "assert True" },
    { name: "b", code: "assert True" },
  ],
  javascript: [{ name: "a", code: "assert(true);" }],
};

const LESSON = {
  trackSlug: "t",
  moduleSlug: "m",
  slug: "l",
  file: "t/l.mdx",
};

const EXERCISE: ExerciseItem = {
  line: 1,
  starter: { python: "", javascript: "" },
  tests: TESTS,
  testsHash: {
    python: testsHash(TESTS.python),
    javascript: testsHash(TESTS.javascript),
  },
};

let exercises: Map<string, ExerciseItem>;
let userId: string | undefined;
type Rpc = (
  name: string,
  args: { p_passed_count: number; p_total_count: number },
) => Promise<{
  data: boolean | null;
  error: { code: string; message: string } | null;
}>;
let rpc: Mock<Rpc>;
let passed: Set<string>;
const match = vi.fn((filter: { exercise_id: string }) => ({
  limit: async () => ({
    data: passed.has(filter.exercise_id) ? [{ id: 1 }] : [],
    error: null,
  }),
}));
const saveLessonStatus = vi.fn<(...args: unknown[]) => Promise<object>>(
  async () => ({}),
);
const refresh = vi.fn();
const awardBadges = vi.fn<(...args: unknown[]) => Promise<void>>(
  async () => {},
);

vi.mock("next/cache", () => ({ refresh: () => refresh() }));
vi.mock("@/achievements/award", () => ({
  awardBadges: (...args: unknown[]) => awardBadges(...args),
}));
vi.mock("@/lib/content/loader", () => ({
  getLesson: (track: string, module: string, lesson: string) =>
    track === "t" && module === "m" && lesson === "l" ? LESSON : undefined,
}));
vi.mock("@/lib/content/lesson-items", () => ({
  getLessonItems: async () => ({ exercises, questions: new Map() }),
}));
vi.mock("@/lib/progress/data", () => ({
  getUserId: async () => userId,
  saveLessonStatus: (...args: unknown[]) => saveLessonStatus(...args),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: (...args: Parameters<Rpc>) => rpc(...args),
    from: () => ({ select: () => ({ match }) }),
  }),
}));

const { recordExerciseAttempt } = await import("./actions");

const input = (overrides: Partial<AttemptInput> = {}): AttemptInput => ({
  track: "t",
  module: "m",
  lesson: "l",
  exerciseId: "one",
  language: "python",
  code: "x = 1",
  testsHash: testsHash(TESTS[overrides.language ?? "python"] ?? []),
  passed: 2,
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  exercises = new Map([
    ["one", EXERCISE],
    ["two", EXERCISE],
  ]);
  userId = "user-1";
  rpc = vi.fn(
    async (
      _name: string,
      args: { p_passed_count: number; p_total_count: number },
    ) => ({
      data: args.p_passed_count === args.p_total_count,
      error: null,
    }),
  );
  passed = new Set(["one"]);
});

describe("recordExerciseAttempt", () => {
  it("records the attempt with the server's test count and hash", async () => {
    await expect(recordExerciseAttempt(input({ passed: 1 }))).resolves.toEqual({
      saved: true,
      lessonCompleted: false,
    });
    expect(rpc).toHaveBeenCalledWith("record_exercise_attempt", {
      p_track_slug: "t",
      p_module_slug: "m",
      p_lesson_slug: "l",
      p_exercise_id: "one",
      p_language: "python",
      p_code: "x = 1",
      p_tests_hash: testsHash(TESTS.python),
      p_passed_count: 1,
      p_total_count: 2,
    });
    expect(match).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(awardBadges).not.toHaveBeenCalled();
  });

  it.each([
    ["an unknown lesson", { lesson: "nope" }],
    ["an unknown exercise", { exerciseId: "nope" }],
    ["an unknown language", { language: "ruby" as never }],
  ])("rejects %s without saving", async (_, overrides) => {
    const result = await recordExerciseAttempt(input(overrides));
    expect(result).toEqual({
      saved: false,
      error: "This exercise no longer exists.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["changed tests", testsHash(TESTS.python.slice(1))],
    ["no hash, from a tab older than this check", undefined as never],
  ])("asks for a refresh on %s", async (_, hash) => {
    const result = await recordExerciseAttempt(input({ testsHash: hash }));
    expect(result).toEqual({
      saved: false,
      error: expect.stringContaining("refresh the page"),
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["more passes than tests", { language: "javascript" as const, passed: 2 }],
    ["a negative count", { passed: -1 }],
    ["a fractional count", { passed: 0.5 }],
  ])("rejects %s", async (_, overrides) => {
    const result = await recordExerciseAttempt(input(overrides));
    expect(result).toEqual({
      saved: false,
      error: "Couldn't save this attempt.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects code over 20 KB", async () => {
    const result = await recordExerciseAttempt(
      input({ code: "é".repeat(10241) }),
    );
    expect(result).toEqual({
      saved: false,
      error: "Your code is too long to save (20 KB).",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("saves nothing for a signed-out reader", async () => {
    userId = undefined;
    await expect(recordExerciseAttempt(input())).resolves.toEqual({
      saved: false,
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("passes on the rate-limit message", async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: {
        code: "PT429",
        message: "Too many attempts. Wait a minute and try again.",
      },
    });
    await expect(recordExerciseAttempt(input())).resolves.toEqual({
      saved: false,
      error: "Too many attempts. Wait a minute and try again.",
    });
  });

  it("hides other database errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "XX000", message: "boom" },
    });
    await expect(recordExerciseAttempt(input())).resolves.toEqual({
      saved: false,
      error: "Couldn't save this attempt.",
    });
  });

  it("doesn't complete the lesson while an exercise is unpassed", async () => {
    await expect(recordExerciseAttempt(input())).resolves.toEqual({
      saved: true,
      lessonCompleted: false,
    });
    expect(match).toHaveBeenCalledWith({
      user_id: "user-1",
      track_slug: "t",
      module_slug: "m",
      lesson_slug: "l",
      exercise_id: "two",
      passed: true,
    });
    expect(saveLessonStatus).not.toHaveBeenCalled();
    // The pass may have earned XP or a badge.
    expect(refresh).toHaveBeenCalled();
    expect(awardBadges).toHaveBeenCalledWith(expect.anything(), "user-1");
  });

  it("completes the lesson once every exercise has a pass", async () => {
    passed = new Set(["one", "two"]);
    await expect(recordExerciseAttempt(input())).resolves.toEqual({
      saved: true,
      lessonCompleted: true,
    });
    expect(saveLessonStatus).toHaveBeenCalledWith(
      expect.anything(),
      "user-1",
      LESSON,
      true,
    );
    expect(refresh).toHaveBeenCalled();
    // Badges have to see the completed lesson.
    expect(awardBadges).toHaveBeenCalledAfter(saveLessonStatus);
  });
});
