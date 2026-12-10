import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createJsRunner, type WorkerLike } from "./js-runner";
import type { RunRequest, WorkerMessage } from "./protocol";
import type { OutputLine } from "./types";

/** A fake worker the test drives by hand. */
class FakeWorker implements WorkerLike {
  posted: RunRequest[] = [];
  terminated = false;
  private listeners: Record<string, ((event: unknown) => void)[]> = {};

  addEventListener(type: string, listener: (event: never) => void): void {
    (this.listeners[type] ??= []).push(listener as (event: unknown) => void);
  }
  postMessage(message: RunRequest) {
    this.posted.push(message);
  }
  terminate() {
    this.terminated = true;
  }
  send(message: WorkerMessage) {
    this.listeners.message?.forEach((l) => l({ data: message }));
  }
  fail(message: string) {
    this.listeners.error?.forEach((l) => l({ message, preventDefault() {} }));
  }
}

let workers: FakeWorker[];
function setup() {
  workers = [];
  return createJsRunner(() => {
    const w = new FakeWorker();
    workers.push(w);
    return w;
  });
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createJsRunner", () => {
  it("streams output and resolves ok when the worker is done", async () => {
    const runner = setup();
    const output: OutputLine[] = [];
    const result = runner.run("console.log(1)", {
      onOutput: (l) => output.push(l),
      timeoutMs: 1000,
    });

    expect(workers[0].posted).toEqual([
      { type: "run", code: "console.log(1)" },
    ]);
    workers[0].send({ type: "output", line: { stream: "stdout", text: "1" } });
    workers[0].send({ type: "done" });

    await expect(result).resolves.toEqual({ status: "ok" });
    expect(output).toEqual([{ stream: "stdout", text: "1" }]);
    expect(workers[0].terminated).toBe(true);
  });

  it("reports errors from the worker", async () => {
    const runner = setup();
    const result = runner.run("x", { onOutput: () => {}, timeoutMs: 1000 });
    workers[0].send({
      type: "done",
      error: "ReferenceError: x is not defined (line 1)",
    });
    await expect(result).resolves.toEqual({
      status: "error",
      error: "ReferenceError: x is not defined (line 1)",
    });
  });

  it("terminates a runaway worker after the timeout and uses a fresh one next run", async () => {
    const runner = setup();
    const onOutput = vi.fn();
    const result = runner.run("while (true) {}", { onOutput, timeoutMs: 2000 });

    vi.advanceTimersByTime(1999);
    expect(workers[0].terminated).toBe(false);
    vi.advanceTimersByTime(1);
    await expect(result).resolves.toMatchObject({ status: "timeout" });
    expect(workers[0].terminated).toBe(true);

    // Late messages from the dead worker are ignored.
    workers[0].send({
      type: "output",
      line: { stream: "stdout", text: "late" },
    });
    expect(onOutput).not.toHaveBeenCalled();

    const next = runner.run("1", { onOutput, timeoutMs: 2000 });
    expect(workers).toHaveLength(2);
    workers[1].send({ type: "done" });
    await expect(next).resolves.toEqual({ status: "ok" });
  });

  it("cancels on abort", async () => {
    const runner = setup();
    const controller = new AbortController();
    const result = runner.run("1", {
      onOutput: () => {},
      timeoutMs: 1000,
      signal: controller.signal,
    });
    controller.abort();
    await expect(result).resolves.toEqual({
      status: "error",
      error: "Run cancelled",
    });
    expect(workers[0].terminated).toBe(true);
  });

  it("reports a worker that fails to load", async () => {
    const runner = setup();
    const result = runner.run("1", { onOutput: () => {}, timeoutMs: 1000 });
    workers[0].fail("boom");
    await expect(result).resolves.toEqual({ status: "error", error: "boom" });
  });

  it("resolves with an error when the worker can't be created", async () => {
    const runner = createJsRunner(() => {
      throw new Error("no workers");
    });
    await expect(
      runner.run("1", { onOutput: () => {}, timeoutMs: 1000 }),
    ).resolves.toEqual({
      status: "error",
      error: "The code runner failed to start: no workers",
    });
  });

  it("dispose stops running workers", async () => {
    const runner = setup();
    const result = runner.run("1", { onOutput: () => {}, timeoutMs: 1000 });
    runner.dispose();
    await expect(result).resolves.toMatchObject({ status: "error" });
    expect(workers[0].terminated).toBe(true);
  });
});
