import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CHECK_VERSION_EVENT } from "@/lib/version";

let live: string;
const fetchMock = vi.fn(async () => Response.json({ version: live }));

beforeEach(() => {
  live = "v1";
  vi.useFakeTimers();
  vi.resetModules();
  vi.stubEnv("APP_VERSION", "v1");
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockClear();
});

async function setup() {
  const { NewVersionToast, VERSION_CHECK_MS } =
    await import("./new-version-toast");
  render(<NewVersionToast />);
  return () => act(() => vi.advanceTimersByTimeAsync(VERSION_CHECK_MS));
}
const toast = () =>
  screen.queryByText("A new version of Bytewise is available.");
const trigger = (target: EventTarget, type: string) =>
  act(async () => {
    target.dispatchEvent(new Event(type));
    await vi.advanceTimersByTimeAsync(0);
  });

it("shows once a new version is live, and keeps showing if a check fails", async () => {
  const tick = await setup();
  await tick();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(toast()).toBeNull();

  live = "v2";
  await tick();
  expect(toast()).toBeInTheDocument();
  fetchMock.mockRejectedValueOnce(new Error("offline"));
  await tick();
  expect(toast()).toBeInTheDocument();
});

it("hides again after a rollback to this tab's version", async () => {
  const tick = await setup();
  live = "v2";
  await tick();
  expect(toast()).toBeInTheDocument();
  live = "v1";
  await tick();
  expect(toast()).toBeNull();
});

it("stays dismissed until the next deploy", async () => {
  const tick = await setup();
  live = "v2";
  await tick();
  fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  await tick();
  expect(toast()).toBeNull();
  live = "v3";
  await tick();
  expect(toast()).toBeInTheDocument();
});

it.each([
  ["the reader returns to the tab", () => document, "visibilitychange"],
  ["an exercise asks", () => window, CHECK_VERSION_EVENT],
])("checks when %s", async (_, target, type) => {
  await setup();
  live = "v2";
  await trigger(target(), type);
  expect(toast()).toBeInTheDocument();
});

it("doesn't check on a timer while the tab is hidden", async () => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  const tick = await setup();
  await tick();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("is off when the build has no version", async () => {
  vi.stubEnv("APP_VERSION", "");
  const tick = await setup();
  await tick();
  expect(fetchMock).not.toHaveBeenCalled();
});
