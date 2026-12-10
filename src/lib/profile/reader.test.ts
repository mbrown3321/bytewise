import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkReader, confirmReader, resetReader } from "./reader";

// The signed-in reader's id; undefined when signed out, an Error when the
// session can't be checked (offline).
let sessionUserId: string | Error | undefined;
vi.mock("./client", () => ({
  getSessionUserId: async () => {
    if (sessionUserId instanceof Error) throw sessionUserId;
    return sessionUserId;
  },
}));

const reload = vi.fn();
beforeEach(() => {
  resetReader();
  vi.stubGlobal("location", { reload });
});
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("confirmReader", () => {
  it("allows the reader the page loaded for", async () => {
    sessionUserId = "a";
    await checkReader();
    expect(await confirmReader()).toBe(true);
    expect(reload).not.toHaveBeenCalled();
  });

  it("returns false when signed out, without reloading", async () => {
    sessionUserId = "a";
    await checkReader();
    sessionUserId = undefined;
    expect(await confirmReader()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads for another reader", async () => {
    sessionUserId = "a";
    await checkReader();
    sessionUserId = "b";
    expect(await confirmReader()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("claims a page that loaded signed out", async () => {
    sessionUserId = undefined;
    await checkReader();
    sessionUserId = "b";
    expect(await confirmReader()).toBe(true);
    sessionUserId = "c";
    expect(await confirmReader()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("throws when the session can't be checked", async () => {
    sessionUserId = new Error("offline");
    await expect(confirmReader()).rejects.toThrow("offline");
  });
});

describe("checkReader", () => {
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
  });
});
