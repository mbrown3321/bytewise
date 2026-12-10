import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { waitForInput } from "./input-channel";
import type { PyRunRequest, PyWorkerMessage } from "./protocol";
import {
  LOAD_TIMEOUT_MS,
  createPyRunner,
  type PyWorkerLike,
} from "./py-runner";
import type { OutputLine, RunOptions } from "./types";

/** A fake worker the test drives by hand. */
class FakeWorker implements PyWorkerLike {
  posted: PyRunRequest[] = [];
  terminated = false;
  private listeners: Record<string, ((event: unknown) => void)[]> = {};

  addEventListener(type: string, listener: (event: never) => void): void {
    (this.listeners[type] ??= []).push(listener as (event: unknown) => void);
  }
  postMessage(message: PyRunRequest) {
    this.posted.push(message);
  }
  terminate() {
    this.terminated = true;
  }
  send(message: PyWorkerMessage) {
    this.listeners.message?.forEach((l) => l({ data: message }));
  }
  fail(message: string) {
    this.listeners.error?.forEach((l) => l({ message, preventDefault() {} }));
  }
}

let workers: FakeWorker[];
function setup(isolated = true) {
  workers = [];
  return createPyRunner(
    () => {
      const w = new FakeWorker();
      workers.push(w);
      return w;
    },
    () => isolated,
  );
}

const options = (extra: Partial<RunOptions> = {}): RunOptions => ({
  onOutput: () => {},
  timeoutMs: 1000,
  ...extra,
});
/** Lets promise callbacks (the runner waiting on `ready`) run. */
const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createPyRunner", () => {
  it("reports loading, waits for Pyodide, then streams output", async () => {
    const runner = setup();
    const output: OutputLine[] = [];
    const onStatus = vi.fn();
    const result = runner.run(
      "print(1)",
      options({ onOutput: (l) => output.push(l), onStatus }),
    );

    expect(onStatus).toHaveBeenLastCalledWith("loading");
    await flush();
    expect(workers[0].posted).toEqual([]);

    workers[0].send({ type: "ready" });
    await flush();
    expect(onStatus).toHaveBeenLastCalledWith("running");
    expect(workers[0].posted).toMatchObject([
      { type: "run", code: "print(1)" },
    ]);
    workers[0].send({ type: "output", line: { stream: "stdout", text: "1" } });
    workers[0].send({ type: "done" });

    await expect(result).resolves.toEqual({ status: "ok" });
    expect(output).toEqual([{ stream: "stdout", text: "1" }]);
  });

  it("keeps the worker warm between runs and skips the loading status", async () => {
    const runner = setup();
    const first = runner.run("x = 1", options());
    workers[0].send({ type: "ready" });
    await flush();
    workers[0].send({ type: "done" });
    await first;
    expect(workers[0].terminated).toBe(false);

    const onStatus = vi.fn();
    const second = runner.run("print(x)", options({ onStatus }));
    await flush();
    expect(onStatus.mock.calls).toEqual([["running"]]);
    expect(workers).toHaveLength(1);
    workers[0].send({
      type: "done",
      error: "NameError: name 'x' is not defined (line 1)",
    });
    await expect(second).resolves.toEqual({
      status: "error",
      error: "NameError: name 'x' is not defined (line 1)",
    });
  });

  it("doesn't start the timeout until Pyodide has loaded", async () => {
    const runner = setup();
    const result = runner.run("pass", options({ timeoutMs: 1000 }));
    await vi.advanceTimersByTimeAsync(5000);
    workers[0].send({ type: "ready" });
    await flush();
    workers[0].send({ type: "done" });
    await expect(result).resolves.toEqual({ status: "ok" });
  });

  it("terminates a runaway worker after the timeout and starts a new one next run", async () => {
    const runner = setup();
    const onOutput = vi.fn();
    const result = runner.run(
      "while True: pass",
      options({ onOutput, timeoutMs: 2000 }),
    );
    workers[0].send({ type: "ready" });
    await flush();

    await vi.advanceTimersByTimeAsync(1999);
    expect(workers[0].terminated).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toMatchObject({ status: "timeout" });
    expect(workers[0].terminated).toBe(true);

    workers[0].send({
      type: "output",
      line: { stream: "stdout", text: "late" },
    });
    expect(onOutput).not.toHaveBeenCalled();

    const next = runner.run("pass", options());
    expect(workers).toHaveLength(2);
    workers[1].send({ type: "ready" });
    await flush();
    workers[1].send({ type: "done" });
    await expect(next).resolves.toEqual({ status: "ok" });
  });

  it("answers input() through the shared buffer without counting the wait toward the timeout", async () => {
    const runner = setup();
    let answer!: (text: string) => void;
    const onInput = vi.fn(
      () => new Promise<string>((resolve) => (answer = resolve)),
    );
    const result = runner.run(
      "input('Name: ')",
      options({ onInput, timeoutMs: 1000 }),
    );
    workers[0].send({ type: "ready" });
    await flush();

    const buffer = workers[0].posted[0].input!;
    expect(buffer).toBeInstanceOf(SharedArrayBuffer);
    await vi.advanceTimersByTimeAsync(600);
    workers[0].send({ type: "input", prompt: "Name: " });
    expect(onInput).toHaveBeenCalledWith("Name: ");

    // A long wait for the reader doesn't time the run out.
    await vi.advanceTimersByTimeAsync(10_000);
    answer("Ada");
    await flush();
    expect(waitForInput(buffer)).toBe("Ada");

    // The 400ms left before the wait still apply.
    await vi.advanceTimersByTimeAsync(399);
    workers[0].send({
      type: "output",
      line: { stream: "stdout", text: "Name: Ada" },
    });
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toMatchObject({ status: "timeout" });
  });

  it("refuses input() when there's no onInput or it fails", async () => {
    const runner = setup();
    const result = runner.run("input()", options());
    workers[0].send({ type: "ready" });
    await flush();
    workers[0].send({ type: "input", prompt: "" });
    await flush();
    expect(waitForInput(workers[0].posted[0].input!)).toBeNull();
    workers[0].send({ type: "done", error: "RuntimeError: no input (line 1)" });
    await expect(result).resolves.toMatchObject({ status: "error" });

    const failing = runner.run(
      "input()",
      options({ onInput: () => Promise.reject(new Error("gone")) }),
    );
    await flush();
    workers[0].send({ type: "input", prompt: "" });
    await flush();
    expect(waitForInput(workers[0].posted[1].input!)).toBeNull();
    workers[0].send({ type: "done" });
    await failing;
  });

  it("sends no input buffer when the page isn't cross-origin isolated", async () => {
    const runner = setup(false);
    void runner.run("input()", options());
    workers[0].send({ type: "ready" });
    await flush();
    expect(workers[0].posted[0].input).toBeUndefined();
  });

  it("reports a load failure and retries with a new worker next time", async () => {
    const runner = setup();
    const result = runner.run("pass", options());
    workers[0].send({ type: "load-error", error: "network down" });
    await expect(result).resolves.toEqual({
      status: "error",
      error: "Python failed to load: network down",
    });
    expect(workers[0].terminated).toBe(true);

    void runner.run("pass", options());
    expect(workers).toHaveLength(2);
  });

  it("gives up when loading takes too long", async () => {
    const runner = setup();
    const result = runner.run("pass", options());
    await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS);
    await expect(result).resolves.toMatchObject({ status: "error" });
    expect(workers[0].terminated).toBe(true);
  });

  it("reports a worker that fails mid-run", async () => {
    const runner = setup();
    const result = runner.run("pass", options());
    workers[0].send({ type: "ready" });
    await flush();
    workers[0].fail("out of memory");
    await expect(result).resolves.toEqual({
      status: "error",
      error: "out of memory",
    });
    expect(workers[0].terminated).toBe(true);
  });

  it("cancels on abort, on a new run, and on dispose", async () => {
    const runner = setup();
    const controller = new AbortController();
    const aborted = runner.run("pass", options({ signal: controller.signal }));
    workers[0].send({ type: "ready" });
    await flush();
    controller.abort();
    await expect(aborted).resolves.toEqual({
      status: "error",
      error: "Run cancelled",
    });
    expect(workers[0].terminated).toBe(true);

    const replaced = runner.run("pass", options());
    workers[1].send({ type: "ready" });
    await flush();
    void runner.run("pass", options());
    await expect(replaced).resolves.toEqual({
      status: "error",
      error: "Run cancelled",
    });
    expect(workers[1].terminated).toBe(true);

    const disposed = runner.run("pass", options());
    runner.dispose();
    await expect(disposed).resolves.toEqual({
      status: "error",
      error: "Run cancelled",
    });
    expect(workers.every((w) => w.terminated)).toBe(true);

    await expect(
      runner.run("pass", options({ signal: AbortSignal.abort() })),
    ).resolves.toEqual({
      status: "error",
      error: "Run cancelled",
    });
  });

  it("keeps loading Pyodide when a run is cancelled before its code starts", async () => {
    const runner = setup();
    const controller = new AbortController();
    const aborted = runner.run("pass", options({ signal: controller.signal }));
    controller.abort();
    await expect(aborted).resolves.toEqual({
      status: "error",
      error: "Run cancelled",
    });
    expect(workers[0].terminated).toBe(false);

    const next = runner.run("print(1)", options());
    expect(workers).toHaveLength(1);
    workers[0].send({ type: "ready" });
    await flush();
    expect(workers[0].posted).toMatchObject([{ code: "print(1)" }]);
    workers[0].send({ type: "done" });
    await expect(next).resolves.toEqual({ status: "ok" });
  });

  it("settles a pending preload when the worker is disposed", async () => {
    const runner = setup();
    const preloaded = runner.preload();
    runner.dispose();
    await expect(preloaded).resolves.toBeUndefined();
  });

  it("preloads Pyodide once", async () => {
    const runner = setup();
    const preloaded = runner.preload();
    void runner.preload();
    expect(workers).toHaveLength(1);
    workers[0].send({ type: "ready" });
    await expect(preloaded).resolves.toBeUndefined();
  });
});
