import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import type { QuizAnswerKey } from "@/lib/content/quizzes";
import type { AnswerInput } from "./actions";
import { answerKeyHash } from "./key-hash";

const LESSON = {
  trackSlug: "t",
  moduleSlug: "m",
  slug: "l",
  file: "t/l.mdx",
};

const PICK_ONE: QuizAnswerKey = {
  options: 3,
  correct: [1],
  hash: answerKeyHash(["a", "b", "c"], [1]),
};
const PICK_MANY: QuizAnswerKey = {
  options: 4,
  correct: [0, 2],
  hash: answerKeyHash(["a", "b", "c", "d"], [0, 2]),
};

let questions: Map<string, QuizAnswerKey>;
let exercises: Map<string, unknown>;
let userId: string | undefined;
type Rpc = (
  name: string,
  args: { p_correct: boolean },
) => Promise<{
  data: boolean | null;
  error: { code: string; message: string } | null;
}>;
let rpc: Mock<Rpc>;
// What the completion check finds: exercises with a pass, and the key hash
// each question was answered correctly under.
let passed: Set<string>;
let correct: Map<string, string>;
const from = vi.fn((table: string) => ({
  select: () => ({
    match: (filter: {
      exercise_id?: string;
      question_id?: string;
      key_hash?: string;
    }) => ({
      limit: async () => ({
        data: (
          table === "exercise_attempts"
            ? passed.has(filter.exercise_id!)
            : correct.get(filter.question_id!) === filter.key_hash
        )
          ? [{ id: 1 }]
          : [],
        error: null,
      }),
    }),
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
vi.mock("@/lib/content/quizzes", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getLessonQuizzes: () => questions,
}));
vi.mock("@/lib/content/exercises", () => ({
  getLessonExercises: () => exercises,
}));
vi.mock("@/lib/progress/data", () => ({
  getUserId: async () => userId,
  saveLessonStatus: (...args: unknown[]) => saveLessonStatus(...args),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: (...args: Parameters<Rpc>) => rpc(...args),
    from,
  }),
}));

const { recordQuizAnswer } = await import("./actions");

const input = (overrides: Partial<AnswerInput> = {}): AnswerInput => ({
  track: "t",
  module: "m",
  lesson: "l",
  questionId: "pick-one",
  selected: [1],
  keyHash: (overrides.questionId === "pick-many" ? PICK_MANY : PICK_ONE).hash,
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  questions = new Map([
    ["pick-one", PICK_ONE],
    ["pick-many", PICK_MANY],
  ]);
  exercises = new Map();
  userId = "user-1";
  rpc = vi.fn(async (_name: string, args: { p_correct: boolean }) => ({
    data: args.p_correct,
    error: null,
  }));
  passed = new Set();
  correct = new Map([["pick-one", PICK_ONE.hash]]);
});

describe("recordQuizAnswer", () => {
  it("grades a wrong answer on the server and saves it", async () => {
    await expect(recordQuizAnswer(input({ selected: [0] }))).resolves.toEqual({
      saved: true,
      correct: false,
      lessonCompleted: false,
    });
    expect(rpc).toHaveBeenCalledWith("record_quiz_answer", {
      p_track_slug: "t",
      p_module_slug: "m",
      p_lesson_slug: "l",
      p_question_id: "pick-one",
      p_selected: [0],
      p_option_count: 3,
      p_key_hash: PICK_ONE.hash,
      p_correct: false,
    });
    expect(from).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(awardBadges).not.toHaveBeenCalled();
  });

  it("grades a multiple-select answer in any order", async () => {
    await recordQuizAnswer(
      input({ questionId: "pick-many", selected: [2, 0] }),
    );
    expect(rpc).toHaveBeenCalledWith(
      "record_quiz_answer",
      expect.objectContaining({ p_selected: [2, 0], p_correct: true }),
    );
  });

  it.each([
    ["an unknown lesson", { lesson: "nope" }],
    ["an unknown question", { questionId: "nope" }],
  ])("rejects %s without saving", async (_, overrides) => {
    await expect(recordQuizAnswer(input(overrides))).resolves.toEqual({
      saved: false,
      error: "This question no longer exists.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("asks for a refresh when the question changed", async () => {
    const result = await recordQuizAnswer(
      input({ keyHash: answerKeyHash(["a", "b", "c"], [2]) }),
    );
    expect(result).toEqual({
      saved: false,
      error: expect.stringContaining("Refresh the page"),
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["no options", []],
    ["an option that doesn't exist", [3]],
    ["a negative option", [-1]],
    ["a fractional option", [0.5]],
    ["the same option twice", [1, 1]],
    ["something that isn't a list", "1" as never],
  ])("rejects %s", async (_, selected) => {
    await expect(recordQuizAnswer(input({ selected }))).resolves.toEqual({
      saved: false,
      error: "Couldn't save this answer.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("saves nothing for a signed-out reader", async () => {
    userId = undefined;
    await expect(recordQuizAnswer(input())).resolves.toEqual({
      saved: false,
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("passes on the rate-limit message", async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: {
        code: "PT429",
        message: "Too many answers. Wait a minute and try again.",
      },
    });
    await expect(recordQuizAnswer(input())).resolves.toEqual({
      saved: false,
      error: "Too many answers. Wait a minute and try again.",
    });
  });

  it("hides other database errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "XX000", message: "boom" },
    });
    await expect(recordQuizAnswer(input())).resolves.toEqual({
      saved: false,
      error: "Couldn't save this answer.",
    });
  });

  it("doesn't complete the lesson while a question is unanswered", async () => {
    await expect(recordQuizAnswer(input())).resolves.toEqual({
      saved: true,
      correct: true,
      lessonCompleted: false,
    });
    expect(saveLessonStatus).not.toHaveBeenCalled();
    // The correct answer may have earned XP or a badge.
    expect(refresh).toHaveBeenCalled();
    expect(awardBadges).toHaveBeenCalledWith(expect.anything(), "user-1");
  });

  it("doesn't complete the lesson while an exercise is unpassed", async () => {
    correct = new Map([
      ["pick-one", PICK_ONE.hash],
      ["pick-many", PICK_MANY.hash],
    ]);
    exercises = new Map([["sum", {}]]);
    await expect(recordQuizAnswer(input())).resolves.toMatchObject({
      lessonCompleted: false,
    });
    expect(saveLessonStatus).not.toHaveBeenCalled();
  });

  it("doesn't count a correct answer to an older version of a question", async () => {
    correct = new Map([
      ["pick-one", PICK_ONE.hash],
      ["pick-many", answerKeyHash(["d", "c", "b", "a"], [0, 2])],
    ]);
    await expect(recordQuizAnswer(input())).resolves.toMatchObject({
      lessonCompleted: false,
    });
    expect(saveLessonStatus).not.toHaveBeenCalled();
  });

  it("completes the lesson once every question and exercise is done", async () => {
    correct = new Map([
      ["pick-one", PICK_ONE.hash],
      ["pick-many", PICK_MANY.hash],
    ]);
    exercises = new Map([["sum", {}]]);
    passed = new Set(["sum"]);
    await expect(recordQuizAnswer(input())).resolves.toEqual({
      saved: true,
      correct: true,
      lessonCompleted: true,
    });
    expect(saveLessonStatus).toHaveBeenCalledWith(
      expect.anything(),
      "user-1",
      LESSON,
      true,
    );
    // Badges have to see the completed lesson.
    expect(awardBadges).toHaveBeenCalledAfter(saveLessonStatus);
  });
});
