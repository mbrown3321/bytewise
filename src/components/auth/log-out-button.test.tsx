import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LogOutButton } from "./log-out-button";

let sessionUserId: string | Error | undefined;
vi.mock("@/lib/profile/client", () => ({
  getSessionUserId: async () => {
    if (sessionUserId instanceof Error) throw sessionUserId;
    return sessionUserId;
  },
}));
afterEach(() => vi.unstubAllGlobals());

it("posts a plain form, so logging out loads a new page", () => {
  render(<LogOutButton userId="a" />);
  const form = screen.getByRole("button", { name: "Log out" }).closest("form");
  expect(form).toHaveAttribute("action", "/auth/logout");
  expect(form).toHaveAttribute("method", "post");
});

it.each([
  ["reloads when signed out", undefined, true, 1],
  ["reloads for another user", "b", true, 1],
  ["keeps the page for the same user", "a", true, 0],
  ["keeps the page when offline", new Error("offline"), true, 0],
  ["ignores a normal page load", "b", false, 0],
])("after Back, %s", async (_, user, persisted, reloads) => {
  sessionUserId = user;
  const reload = vi.fn();
  vi.stubGlobal("location", { reload });
  render(<LogOutButton userId="a" />);
  await act(async () => {
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted }));
  });
  expect(reload).toHaveBeenCalledTimes(reloads);
});
