import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkReader,
  recordReader,
  resetReader,
  saveAsPageReader,
} from "./reader";

const clearDrafts = vi.fn();
vi.mock("@/lib/exercise/drafts", () => ({ clearDrafts: () => clearDrafts() }));

// The signed-in reader's id; undefined when signed out, an Error when the
// session can't be checked (offline).
let sessionUserId: string | Error | undefined;
// Answers for the next lookups, before falling back to sessionUserId.
const lookups: (string | Error)[] = [];
vi.mock("./client", () => ({
  getSessionUserId: async () => {
    const id = lookups.shift() ?? sessionUserId;
    if (id instanceof Error) throw id;
    return id;
  },
}));

const reload = vi.fn();
beforeEach(() => {
  resetReader();
  lookups.length = 0;
  vi.stubGlobal("location", { reload });
});
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("saveAsPageReader", () => {
  // Like a server action, saves only for the signed-in reader.
  const save = vi.fn(async (readerId: string) => ({
    saved: readerId === sessionUserId,
  }));

  it("saves for the reader the page loaded for", async () => {
    sessionUserId = "a";
    await checkReader();
    await expect(saveAsPageReader(save)).resolves.toEqual({ saved: true });
    expect(save).toHaveBeenCalledExactlyOnceWith("a");
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads when it's refused because another reader signed in", async () => {
    sessionUserId = "a";
    await checkReader();
    sessionUserId = "b";
    await expect(saveAsPageReader(save)).resolves.toEqual({ saved: false });
    expect(save).toHaveBeenCalledExactlyOnceWith("a");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("doesn't reload when it's refused for another reason", async () => {
    sessionUserId = "a";
    save.mockResolvedValueOnce({ saved: false });
    await expect(saveAsPageReader(save)).resolves.toEqual({ saved: false });
    expect(reload).not.toHaveBeenCalled();
  });

  it("keeps the page when the reader's session has ended", async () => {
    sessionUserId = "a";
    await checkReader();
    sessionUserId = undefined;
    await expect(saveAsPageReader(save)).resolves.toEqual({ saved: false });
    expect(reload).not.toHaveBeenCalled();
  });

  it("claims a page that loaded signed out for the first reader", async () => {
    sessionUserId = undefined;
    await checkReader();
    await expect(saveAsPageReader(save)).resolves.toBeUndefined();
    expect(save).not.toHaveBeenCalled();
    sessionUserId = "b";
    await expect(saveAsPageReader(save)).resolves.toEqual({ saved: true });
    sessionUserId = "c";
    await saveAsPageReader(save);
    expect(save).toHaveBeenLastCalledWith("b");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("claims a page once when two saves start together", async () => {
    sessionUserId = undefined;
    await checkReader();
    sessionUserId = "a";
    const first = saveAsPageReader(save);
    const second = saveAsPageReader(save);
    // Both are looking up the session; the second finds another reader.
    lookups.push("a", "b");
    sessionUserId = "b";
    await Promise.all([first, second]);
    expect(save.mock.calls).toEqual([["a"], ["a"]]);
    expect(reload).toHaveBeenCalled();
  });

  it("reloads after a refusal when the first session lookup failed", async () => {
    lookups.push(new Error("offline"), "a");
    sessionUserId = "b";
    await expect(saveAsPageReader(save)).resolves.toEqual({ saved: false });
    expect(save).toHaveBeenCalledExactlyOnceWith("a");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("throws when the session can't be checked", async () => {
    sessionUserId = new Error("offline");
    await expect(saveAsPageReader(save)).rejects.toThrow("offline");
    expect(save).not.toHaveBeenCalled();
  });
});

describe("recordReader", () => {
  it("gives a page that loaded signed out to the reader it renders for", async () => {
    sessionUserId = undefined;
    await checkReader();
    recordReader("a");
    sessionUserId = "a";
    await checkReader();
    expect(reload).not.toHaveBeenCalled();
    sessionUserId = "b";
    await checkReader();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("wins when the first lookup failed and someone else signed in", async () => {
    sessionUserId = new Error("offline");
    await checkReader();
    recordReader("a");
    sessionUserId = "b";
    await checkReader();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("doesn't change whose page it is", async () => {
    sessionUserId = "a";
    await checkReader();
    recordReader("b");
    sessionUserId = "b";
    await checkReader();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("checkReader", () => {
  it("deletes the last reader's drafts when it reloads for another", async () => {
    sessionUserId = "a";
    await checkReader();
    expect(clearDrafts).not.toHaveBeenCalled();
    sessionUserId = "b";
    await checkReader();
    expect(clearDrafts).toHaveBeenCalledTimes(1);
  });

  it("records the reader again after a failed first lookup", async () => {
    sessionUserId = new Error("offline");
    await checkReader();
    sessionUserId = "a";
    await checkReader();
    sessionUserId = "b";
    await checkReader();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("waits for the first lookup before comparing", async () => {
    sessionUserId = "a";
    const first = checkReader();
    sessionUserId = "b";
    await Promise.all([first, checkReader()]);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads a signed-out page only when asked to", async () => {
    sessionUserId = "a";
    await checkReader();
    sessionUserId = undefined;
    await checkReader();
    expect(reload).not.toHaveBeenCalled();
    await checkReader(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(clearDrafts).not.toHaveBeenCalled();
  });
});
