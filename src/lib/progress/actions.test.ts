import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LessonItems } from "@/lib/content/lesson-plugins";
import { MAX_CODE_BYTES, type AttemptInput } from "./attempts";

const LESSON = { id: "l", trackSlug: "t", moduleSlug: "m", slug: "l-slug" };

const ITEMS: LessonItems = {
  exercises: new Map([
    [
      "sum",
      {
        line: 1,
        starter: { python: "", javascript: "" },
        tests: { python: [], javascript: [] },
        testsHash: { python: "py-hash", javascript: "js-hash" },
      },
    ],
  ]),
  questions: new Map([
    ["pick-one", { options: 3, correct: [1], hash: "one-hash" }],
    ["pick-many", { options: 4, correct: [0, 2], hash: "many-hash" }],
  ]),
};
const ITEM_ROWS = [
  { kind: "exercise", item_id: "sum" },
  { kind: "question", item_id: "pick-one", content_hash: "one-hash" },
  { kind: "question", item_id: "pick-many", content_hash: "many-hash" },
];

let userId: string | undefined;
const { rpc, awardBadges, refresh, redirect } = vi.hoisted(() => ({
  rpc: vi.fn<
    (
      name: string,
      args: object,
    ) => Promise<{ error: { code: string; message: string } | null }>
  >(async () => ({ error: null })),
  awardBadges: vi.fn(async () => {}),
  refresh: vi.fn(),
  redirect: vi.fn((href: string) => {
    throw new Error(`redirect ${href}`);
  }),
}));
const readerClient = { name: "the reader's client" };

vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/achievements/award", () => ({ awardBadges }));
vi.mock("@/lib/manifest", () => ({
  getLessonById: (id: string) => (id === "l" ? LESSON : undefined),
  getLessonItems: () => ITEMS,
}));
vi.mock("./data", () => ({ getUserId: async () => userId }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => readerClient,
}));
vi.mock("@/lib/supabase/admin", () => ({
  callSubmitAttempt: (args: object) => rpc("submit_attempt", args),
  callSetLessonCompleted: (args: object) => rpc("set_lesson_completed", args),
}));

const { setLessonCompleted, submitAttempt: submitAs } =
  await import("./actions");
const submitAttempt = (input: AttemptInput) => submitAs(input, "user-1");

type Input<Kind> = Extract<AttemptInput, { kind: Kind }>;
const check = (overrides: Partial<Input<"exercise">> = {}): AttemptInput => ({
  kind: "exercise",
  lessonId: "l",
  itemId: "sum",
  contentHash: "py-hash",
  language: "python",
  code: "x = 1",
  passed: true,
  ...overrides,
});
const answer = (overrides: Partial<Input<"question">> = {}): AttemptInput => ({
  kind: "question",
  lessonId: "l",
  itemId: "pick-one",
  contentHash: "one-hash",
  selected: [1],
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  userId = "user-1";
});

describe("submitAttempt", () => {
  it.each([
    ["another reader's page", "user-2"],
    ["a page that didn't say whose it was", undefined as unknown as string],
  ])("saves nothing from %s", async (_name, readerId) => {
    await expect(submitAs(check(), readerId)).resolves.toEqual({
      saved: false,
      error: "Not saved: refresh the page to continue.",
    });
    expect(rpc).not.toHaveBeenCalled();
    expect(awardBadges).not.toHaveBeenCalled();
  });

  it("saves a passing Check, then badges, then refreshes", async () => {
    await expect(submitAttempt(check())).resolves.toEqual({ saved: true });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("submit_attempt", {
      p_user_id: "user-1",
      p_lesson_id: "l",
      p_kind: "exercise",
      p_item_id: "sum",
      p_content_hash: "py-hash",
      p_lesson_items: ITEM_ROWS,
      p_language: "python",
      p_code: "x = 1",
      p_passed: true,
    });
    // Badges have to see the saved progress.
    expect(awardBadges).toHaveBeenCalledAfter(rpc);
    expect(awardBadges).toHaveBeenCalledWith(readerClient, "user-1");
    expect(refresh).toHaveBeenCalled();
  });

  it.each([
    ["a failed Check", check({ passed: false })],
    ["a wrong answer", answer({ selected: [0] })],
  ])("saves %s without looking for badges", async (_, input) => {
    await expect(submitAttempt(input)).resolves.toEqual({ saved: true });
    expect(rpc).toHaveBeenCalledWith(
      "submit_attempt",
      expect.objectContaining({ p_passed: false }),
    );
    expect(awardBadges).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("grades answers itself, whatever the page claims", async () => {
    await submitAttempt({
      ...answer({ selected: [0] }),
      passed: true,
    } as never);
    expect(rpc).toHaveBeenLastCalledWith("submit_attempt", {
      p_user_id: "user-1",
      p_lesson_id: "l",
      p_kind: "question",
      p_item_id: "pick-one",
      p_content_hash: "one-hash",
      p_lesson_items: ITEM_ROWS,
      p_selected: [0],
      p_passed: false,
    });
  });

  it("ignores a user id in the request", async () => {
    await submitAttempt({
      ...answer(),
      userId: "someone-else",
      p_user_id: "someone-else",
    } as never);
    expect(rpc).toHaveBeenCalledWith(
      "submit_attempt",
      expect.objectContaining({ p_user_id: "user-1" }),
    );
  });

  it("takes a multiple-choice answer in any order and saves it sorted", async () => {
    const input = { itemId: "pick-many", contentHash: "many-hash" };
    await submitAttempt(answer({ ...input, selected: [2, 0] }));
    expect(rpc).toHaveBeenLastCalledWith(
      "submit_attempt",
      expect.objectContaining({ p_selected: [0, 2], p_passed: true }),
    );
    await submitAttempt(answer({ ...input, selected: [0] }));
    expect(rpc).toHaveBeenLastCalledWith(
      "submit_attempt",
      expect.objectContaining({ p_passed: false }),
    );
  });

  it.each<[string, AttemptInput, string]>([
    [
      "an unknown lesson",
      check({ lessonId: "nope" }),
      "This lesson no longer exists.",
    ],
    [
      "an unknown exercise",
      check({ itemId: "nope" }),
      "This exercise no longer exists.",
    ],
    [
      "an unknown language",
      check({ language: "ruby" as never }),
      "This exercise no longer exists.",
    ],
    [
      "an unknown question",
      answer({ itemId: "nope" }),
      "This question no longer exists.",
    ],
    [
      "outdated tests",
      check({ contentHash: "js-hash" }),
      "Not saved: this exercise has been updated. Copy your code, refresh the page, and check it again.",
    ],
    [
      "an outdated question",
      answer({ contentHash: "old" }),
      "Not saved: this question has been updated. Refresh the page and answer it again.",
    ],
    [
      "code over 20 KB",
      check({ code: "é".repeat(MAX_CODE_BYTES / 2 + 1) }),
      "Your code is too long to save (20 KB).",
    ],
    [
      "code that isn't text",
      check({ code: 1 as never }),
      "Couldn't save this attempt.",
    ],
    [
      "a result that isn't true or false",
      check({ passed: 1 as never }),
      "Couldn't save this attempt.",
    ],
    ...[[], [3], [-1], [0.5], [1, 1], "1" as never].map(
      (selected): [string, AttemptInput, string] => [
        `the options ${JSON.stringify(selected)}`,
        answer({ selected }),
        "Couldn't save this answer.",
      ],
    ),
  ])("refuses %s", async (_, input, error) => {
    await expect(submitAttempt(input)).resolves.toEqual({
      saved: false,
      error,
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("saves nothing for a signed-out reader", async () => {
    userId = undefined;
    await expect(submitAttempt(check())).resolves.toEqual({ saved: false });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    [check(), "Too many attempts. Wait a minute and try again."],
    [answer(), "Too many answers. Wait a minute and try again."],
  ])("asks for a wait at the rate limit", async (input, error) => {
    rpc.mockResolvedValueOnce({ error: { code: "PT429", message: "" } });
    await expect(submitAttempt(input)).resolves.toEqual({
      saved: false,
      error,
    });
  });

  it("hides other database errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValueOnce({ error: { code: "XX000", message: "boom" } });
    await expect(submitAttempt(answer())).resolves.toEqual({
      saved: false,
      error: "Couldn't save this answer.",
    });
    expect(awardBadges).not.toHaveBeenCalled();
  });
});

describe("setLessonCompleted", () => {
  const formOf = (fields: Record<string, string>) => {
    const data = new FormData();
    for (const [name, value] of Object.entries(fields)) data.set(name, value);
    return data;
  };
  const form = (fields: Record<string, string>) =>
    formOf({ readerId: "user-1", ...fields });

  it.each([
    ["another reader's page", { readerId: "user-2" }],
    ["a page that didn't say whose it was", {}],
  ])("saves nothing from %s", async (_name, reader) => {
    await expect(
      setLessonCompleted(
        {},
        formOf({ lessonId: "l", completed: "true", ...reader }),
      ),
    ).resolves.toEqual({ error: "Not saved: refresh the page to continue." });
    expect(rpc).not.toHaveBeenCalled();
    expect(awardBadges).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each([true, false])("saves completed: %s", async (completed) => {
    await expect(
      setLessonCompleted(
        {},
        form({ lessonId: "l", completed: String(completed) }),
      ),
    ).resolves.toEqual({});
    expect(rpc).toHaveBeenCalledExactlyOnceWith("set_lesson_completed", {
      p_user_id: "user-1",
      p_lesson_id: "l",
      p_completed: completed,
    });
    expect(awardBadges).toHaveBeenCalledTimes(completed ? 1 : 0);
    expect(refresh).toHaveBeenCalled();
  });

  it("asks for a refresh when it can't find the lesson", async () => {
    await expect(
      setLessonCompleted({}, form({ lesson: "l", completed: "true" })),
    ).resolves.toEqual({
      error: "Couldn't find this lesson. Refresh the page.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sends a signed-out reader to log in", async () => {
    userId = undefined;
    await expect(
      setLessonCompleted({}, form({ lessonId: "l", completed: "true" })),
    ).rejects.toThrow(/redirect \/login.*l-slug/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("says when saving fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValueOnce({ error: { code: "XX000", message: "boom" } });
    await expect(
      setLessonCompleted({}, form({ lessonId: "l", completed: "true" })),
    ).resolves.toEqual({
      error: "Couldn't save your progress. Try again in a moment.",
    });
    expect(refresh).not.toHaveBeenCalled();
  });
});
