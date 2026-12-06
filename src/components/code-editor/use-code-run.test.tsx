import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RunOptions, Runner } from "@/lib/runner/types";
import { RUN_TIMEOUT_MS, resetSharedRunners, useCodeRun } from "./use-code-run";

const runs: RunOptions[] = [];
const fakeRunner = (): Runner => ({
  run: async (_code, options) => {
    runs.push(options);
    options.onOutput({ stream: "stdout", text: "keep" });
    options.onOutput({ stream: "stdout", text: "hide" });
    return { status: "ok" };
  },
  dispose: vi.fn(),
});
vi.mock("@/lib/runner/js-runner", () => ({ createJsRunner: fakeRunner }));
vi.mock("@/lib/runner/py-runner", () => ({ createPyRunner: fakeRunner }));

afterEach(() => {
  runs.length = 0;
  resetSharedRunners();
});

describe("useCodeRun", () => {
  it("runs with the defaults and resolves with the result", async () => {
    const { result } = renderHook(() => useCodeRun("javascript"));
    let outcome;
    await act(async () => {
      outcome = await result.current.run("x");
    });
    expect(outcome).toEqual({ status: "ok" });
    expect(runs[0].timeoutMs).toBe(RUN_TIMEOUT_MS);
    expect(runs[0].onInput).toBeDefined();
    expect(result.current.lines.map((l) => l.text)).toEqual(["keep", "hide"]);
  });

  it("takes a per-run timeout, line filter, and no input", async () => {
    const { result } = renderHook(() => useCodeRun("python"));
    await act(async () => {
      await result.current.run("x", {
        timeoutMs: 5,
        input: false,
        onLine: (line) =>
          line.text === "hide" ? undefined : { ...line, text: "changed" },
      });
    });
    expect(runs[0].timeoutMs).toBe(5);
    expect(runs[0].onInput).toBeUndefined();
    expect(result.current.lines.map((l) => l.text)).toEqual(["changed"]);
  });
});
