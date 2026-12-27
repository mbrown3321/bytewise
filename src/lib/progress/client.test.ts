import { beforeEach, expect, it, vi } from "vitest";
import { fetchLatestCode } from "@/lib/exercise/client";
import { fetchLatestAnswer } from "@/lib/quiz/client";

let userId: string | undefined;
let error: Error | null;
const rows = [
  { kind: "exercise", item_id: "x", language: "python", code: "py" },
  { kind: "exercise", item_id: "x", language: "javascript", code: "js" },
  { kind: "exercise", item_id: "other", language: "python", code: "no" },
  // An exercise and a question may share an id.
  { kind: "question", item_id: "x", selected: [2], content_hash: "now" },
];
const rpc = vi.fn(async (...args: unknown[]) => {
  void args;
  return { data: rows, error };
});

vi.mock("@/lib/profile/client", () => ({
  getSessionUserId: async () => userId,
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ rpc }) }));

beforeEach(() => {
  rpc.mockClear();
  userId = "user-1";
  error = null;
});

it("restores a lesson's code and answers with one request", async () => {
  await expect(
    Promise.all([
      fetchLatestCode("l", "x"),
      fetchLatestAnswer("l", "x", "now"),
      fetchLatestCode("l", "new"),
      fetchLatestAnswer("l", "new", "now"),
    ]),
  ).resolves.toEqual([{ python: "py", javascript: "js" }, [2], {}, undefined]);
  expect(rpc).toHaveBeenCalledExactlyOnceWith("get_latest_attempts", {
    p_lesson_id: "l",
  });
});

it("asks again when the reader comes back, or opens another lesson", async () => {
  await fetchLatestCode("l", "x");
  await fetchLatestCode("l", "x");
  await Promise.all([fetchLatestCode("l", "x"), fetchLatestCode("m", "x")]);
  expect(rpc).toHaveBeenCalledTimes(4);
});

it("doesn't restore an answer to a question that has changed", async () => {
  await expect(fetchLatestAnswer("l", "x", "newer")).resolves.toBeUndefined();
});

it("restores nothing when signed out", async () => {
  userId = undefined;
  await expect(fetchLatestCode("l", "x")).resolves.toEqual({});
  expect(rpc).not.toHaveBeenCalled();
});

it("reports a failed request, and tries again next time", async () => {
  error = new Error("boom");
  await expect(fetchLatestCode("l", "x")).rejects.toThrow("boom");
  error = null;
  await expect(fetchLatestAnswer("l", "x", "now")).resolves.toEqual([2]);
});
