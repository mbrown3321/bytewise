// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearDrafts,
  type DraftItem,
  keepDraft,
  loadDrafts,
  removeDraft,
  resetDrafts,
  syncDrafts,
} from "./drafts";

// The signed-in reader's id; undefined when signed out, an Error when the
// session can't be checked (offline).
let sessionUserId: string | Error | undefined;
vi.mock("@/lib/profile/client", () => ({
  getSessionUserId: async () => {
    if (sessionUserId instanceof Error) throw sessionUserId;
    return sessionUserId;
  },
}));

const item: DraftItem = {
  lessonId: "l",
  exerciseId: "ex",
  language: "python",
};
const load = () => loadDrafts("l", "ex");

/** Writes a draft signed out, then signs in as `id`. */
async function draftThenSession(id: string | Error | undefined) {
  sessionUserId = undefined;
  await syncDrafts();
  keepDraft(item, "x = 1", "starter");
  sessionUserId = id;
}

beforeEach(() => {
  resetDrafts();
  sessionStorage.clear();
  sessionUserId = undefined;
});
afterEach(() => vi.unstubAllGlobals());

describe("drafts", () => {
  it("keeps signed-out code per lesson, exercise and language", async () => {
    await draftThenSession(undefined);
    keepDraft({ ...item, language: "javascript" }, "f()", "starter");
    keepDraft({ ...item, exerciseId: "other" }, "other", "starter");
    keepDraft({ ...item, lessonId: "other" }, "other", "starter");
    await expect(load()).resolves.toEqual({
      python: "x = 1",
      javascript: "f()",
    });
  });

  it("keeps nothing until it knows whether the reader is signed in", async () => {
    keepDraft(item, "x = 1", "starter");
    await expect(load()).resolves.toEqual({});
  });

  it("only updates existing drafts for a signed-in reader", async () => {
    await draftThenSession("a");
    await syncDrafts();
    keepDraft(item, "x = 2", "starter");
    keepDraft({ ...item, language: "javascript" }, "f()", "starter");
    await expect(load()).resolves.toEqual({ python: "x = 2" });
  });

  it.each([["b"], [undefined]])(
    "deletes a reader's drafts once the session is %s",
    async (next) => {
      await draftThenSession("a");
      await expect(load()).resolves.toEqual({ python: "x = 1" });
      sessionUserId = next;
      await expect(load()).resolves.toEqual({});
      sessionUserId = "a";
      await expect(load()).resolves.toEqual({});
    },
  );

  it("drops a signed-out draft that's back to the starter", async () => {
    await draftThenSession(undefined);
    keepDraft(item, "starter", "starter");
    await expect(load()).resolves.toEqual({});
    keepDraft(item, "x = 1", "starter");
    await expect(load()).resolves.toEqual({ python: "x = 1" });
  });

  it("keeps a signed-in reader's draft through a Reset and undo", async () => {
    await draftThenSession("a");
    await syncDrafts();
    keepDraft(item, "starter", "starter");
    keepDraft(item, "x = 2", "starter");
    await expect(load()).resolves.toEqual({ python: "x = 2" });
  });

  it("keeps nothing from a reader's page once they're signed out", async () => {
    sessionUserId = "a";
    await syncDrafts();
    // Logged out in another tab, with their saved code still in the editor.
    sessionUserId = undefined;
    await syncDrafts();
    keepDraft(item, "saved to a's account", "starter");
    // A reload starts over, then someone else logs in.
    resetDrafts();
    sessionUserId = "b";
    await expect(load()).resolves.toEqual({});
  });

  it("hides drafts, but keeps them, when the session can't be checked", async () => {
    await draftThenSession(new Error("offline"));
    await expect(load()).resolves.toEqual({});
    sessionUserId = undefined;
    await expect(load()).resolves.toEqual({ python: "x = 1" });
  });

  it("removes a draft only if it still holds the given text", async () => {
    await draftThenSession(undefined);
    removeDraft(item, "older");
    await expect(load()).resolves.toEqual({ python: "x = 1" });
    removeDraft(item, "x = 1");
    await expect(load()).resolves.toEqual({});
  });

  it("clears only its own keys", async () => {
    await draftThenSession("a");
    await syncDrafts();
    sessionStorage.setItem("other", "1");
    clearDrafts();
    expect(Object.keys(sessionStorage)).toEqual(["other"]);
  });

  it("carries on when storage is blocked", async () => {
    vi.stubGlobal("sessionStorage", undefined);
    await draftThenSession(undefined);
    removeDraft(item);
    clearDrafts();
    await expect(load()).resolves.toEqual({});
  });
});
