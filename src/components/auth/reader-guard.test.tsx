import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadDrafts } from "@/lib/exercise/drafts";
import { resetReader } from "@/lib/profile/reader";
import { ReaderGuard } from "./reader-guard";

// The signed-in reader's id; undefined when signed out, an Error when the
// session can't be checked (offline).
let sessionUserId: string | Error | undefined;
vi.mock("@/lib/profile/client", () => ({
  getSessionUserId: async () => {
    if (sessionUserId instanceof Error) throw sessionUserId;
    return sessionUserId;
  },
}));
let pathname = "/learn/a";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

const reload = vi.fn();
beforeEach(() => {
  resetReader();
  sessionStorage.clear();
  pathname = "/learn/a";
  vi.stubGlobal("location", { reload });
});
afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Loads the page for `loadedFor`, then switches the session to `now`. */
async function load(
  loadedFor: string | undefined,
  now: string | Error | undefined,
) {
  sessionUserId = loadedFor;
  const view = render(<ReaderGuard />);
  await act(async () => {});
  sessionUserId = now;
  return view;
}

const cases: [
  string,
  string | undefined,
  string | Error | undefined,
  number,
][] = [
  ["reloads for another reader", "a", "b", 1],
  ["keeps the page for the same reader", "a", "a", 0],
  // An expired session mustn't lose a draft; the next login still reloads.
  ["keeps the page once the reader is signed out", "a", undefined, 0],
  ["keeps a draft written signed out", undefined, "b", 0],
  ["keeps the page when offline", "a", new Error("offline"), 0],
];

describe("ReaderGuard", () => {
  it("doesn't reload when the page loads", async () => {
    await load("a", "a");
    expect(reload).not.toHaveBeenCalled();
  });

  it.each(cases)(
    "when the reader comes back to the tab, %s",
    async (_, loadedFor, now, reloads) => {
      await load(loadedFor, now);
      // jsdom's document never becomes visible on its own.
      vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(reload).toHaveBeenCalledTimes(reloads);
    },
  );

  it("ignores the tab being hidden", async () => {
    await load("a", "b");
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(reload).not.toHaveBeenCalled();
  });

  // Two windows side by side: the one the reader comes back to stays visible.
  it.each(cases)(
    "when the window gets focus, %s",
    async (_, loadedFor, now, reloads) => {
      await load(loadedFor, now);
      await act(async () => {
        window.dispatchEvent(new Event("focus"));
      });
      expect(reload).toHaveBeenCalledTimes(reloads);
    },
  );

  // Reader a's session ends, and reader b logs in from the same tab, then
  // goes Back to a page Next kept in memory, with a's code still in it.
  it.each(cases)("after navigating, %s", async (_, loadedFor, now, reloads) => {
    const { rerender } = await load(loadedFor, now);
    pathname = "/learn/b";
    rerender(<ReaderGuard />);
    await act(async () => {});
    expect(reload).toHaveBeenCalledTimes(reloads);
  });

  // Back after Log out: a signed-out session reloads here too.
  it.each(
    cases.map(([name, loadedFor, now, reloads]) =>
      now === undefined && loadedFor !== undefined
        ? ([
            "reloads once the reader is signed out",
            loadedFor,
            now,
            1,
          ] as const)
        : ([name, loadedFor, now, reloads] as const),
    ),
  )(
    "after the browser restores the page on Back, %s",
    async (_, loadedFor, now, reloads) => {
      await load(loadedFor, now);
      await act(async () => {
        window.dispatchEvent(
          Object.assign(new Event("pageshow"), { persisted: true }),
        );
      });
      expect(reload).toHaveBeenCalledTimes(reloads);
    },
  );

  it("gives signed-out drafts to whoever logs in, and nobody else", async () => {
    sessionStorage.setItem("bytewise:draft:l/ex/python", "x = 1");
    const { rerender } = await load(undefined, "b");
    pathname = "/dashboard";
    rerender(<ReaderGuard />);
    await act(async () => {});
    await expect(loadDrafts("l", "ex")).resolves.toEqual({ python: "x = 1" });
    // Logged out in another tab.
    sessionUserId = undefined;
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(sessionStorage).toHaveLength(0);
  });

  it("ignores a normal page show", async () => {
    await load("a", "b");
    await act(async () => {
      window.dispatchEvent(
        Object.assign(new Event("pageshow"), { persisted: false }),
      );
    });
    expect(reload).not.toHaveBeenCalled();
  });
});
