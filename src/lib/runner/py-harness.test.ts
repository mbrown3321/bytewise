import { loadPyodide, type PyodideAPI } from "pyodide";
import type { PyProxy } from "pyodide/ffi";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestProgram, parseResultLine } from "@/lib/exercise/harness";
import { HARNESS } from "./py-harness";
import { USER_FILE, trimTraceback } from "./py-traceback";

let pyodide: PyodideAPI;
let prepare: (code: string) => PyProxy;
let finish: () => void;
let lines: string[] = [];

beforeAll(async () => {
  pyodide = await loadPyodide();
  pyodide.setStdout({ batched: (line) => lines.push(line) });
  pyodide.setStderr({ batched: (line) => lines.push(line) });
  pyodide.runPython(HARNESS);
  prepare = pyodide.globals.get("_prepare");
  finish = pyodide.globals.get("_finish");
}, 30_000);

beforeEach(() => {
  lines = [];
});

/** Runs a program the way the worker does; returns its output. */
function run(code: string): string[] {
  const globals = prepare(code);
  try {
    pyodide.runPython(code, { globals, filename: USER_FILE });
  } finally {
    globals.destroy();
    finish();
  }
  return lines;
}

function runError(code: string) {
  try {
    run(code);
  } catch (err) {
    return trimTraceback((err as Error).message);
  }
  throw new Error("The program didn't fail");
}

describe("asyncio", () => {
  it("runs tasks at the same time, waiting on timers", () => {
    const code = `
import asyncio, time

async def job(name, seconds):
    print("start", name)
    await asyncio.sleep(seconds)
    print("end", name)
    return name

async def main():
    return await asyncio.gather(job("slow", 0.3), job("quick", 0.2))

start = time.perf_counter()
print(asyncio.run(main()))
elapsed = time.perf_counter() - start
print("waited", elapsed >= 0.29)
print("overlapped", elapsed < 0.5)
`;
    expect(run(code)).toEqual([
      "start slow",
      "start quick",
      "end quick",
      "end slow",
      "['slow', 'quick']",
      "waited True",
      "overlapped True",
    ]);
  });

  it("supports timeouts, queues and task groups, and running more than once", () => {
    const code = `
import asyncio

async def slow():
    try:
        async with asyncio.timeout(0.01):
            await asyncio.sleep(5)
    except TimeoutError:
        print("timed out")

async def produce(queue):
    for number in range(3):
        await queue.put(number)

async def main():
    queue = asyncio.Queue(maxsize=1)
    async with asyncio.TaskGroup() as group:
        group.create_task(produce(queue))
        print([await queue.get() for _ in range(3)])

asyncio.run(slow())
asyncio.run(main())
`;
    expect(run(code)).toEqual(["timed out", "[0, 1, 2]"]);
  });

  it("works through Runner and new_event_loop too", () => {
    const code = `
import asyncio

async def answer():
    await asyncio.sleep(0)
    return 42

with asyncio.Runner() as runner:
    print(runner.run(answer()))
loop = asyncio.new_event_loop()
print(loop.run_until_complete(answer()))
loop.close()
`;
    expect(run(code)).toEqual(["42", "42"]);
  });

  it("points errors at the reader's lines", () => {
    const { text, summary } = runError(`import asyncio

async def main():
    await asyncio.sleep(0)
    return 1 / 0

asyncio.run(main())
`);
    expect(summary).toBe("ZeroDivisionError: division by zero (line 5)");
    expect(text).not.toContain("asyncio/");
  });

  it("stops a program that can never finish waiting", () => {
    const { summary } = runError(`import asyncio

async def main():
    await asyncio.Event().wait()

asyncio.run(main())
`);
    expect(summary).toBe(
      "RuntimeError: Every task is waiting for something that will never happen, so the program can't finish. (line 6)",
    );
  });

  it("refuses to nest asyncio.run, like Python does", () => {
    const { summary } = runError(`import asyncio

async def inner():
    pass

async def main():
    coroutine = inner()
    try:
        asyncio.run(coroutine)
    finally:
        coroutine.close()

asyncio.run(main())
`);
    expect(summary).toContain("cannot be called from a running event loop");
  });

  it("works in exercise tests", () => {
    const code = `
import asyncio

async def double(number):
    await asyncio.sleep(0)
    return number * 2
`;
    const tests = [
      { name: "one", code: "assert_equal(asyncio.run(double(2)), 4)" },
      { name: "two", code: "assert_equal(asyncio.run(double(3)), 7)" },
    ];
    const output = run(buildTestProgram("python", code, tests));
    expect(output.map((line) => parseResultLine(line).result)).toEqual([
      { name: "one", passed: true },
      { name: "two", passed: false, message: "Expected 7, got 6" },
    ]);
  });

  it("trims the errors of a task group to the reader's lines", () => {
    const { text, summary } = runError(`import asyncio

async def fail():
    raise ValueError("boom")

async def main():
    async with asyncio.TaskGroup() as group:
        group.create_task(fail())

asyncio.run(main())
`);
    expect(summary).toBe(
      "ExceptionGroup: unhandled errors in a TaskGroup (1 sub-exception) (line 7)",
    );
    expect(text).toContain('    |   File "main.py", line 4, in fail');
    expect(text).toContain("    | ValueError: boom");
    expect(text).not.toContain("/lib/");
  });

  it("runs to_thread calls without threads", () => {
    const code = `
import asyncio

def half(number):
    return 10 / number

async def main():
    print(await asyncio.to_thread(half, 4))
    results = await asyncio.gather(
        asyncio.to_thread(half, 5), asyncio.to_thread(half, 0), return_exceptions=True
    )
    print(results)

asyncio.run(main())
`;
    expect(run(code)).toEqual([
      "2.5",
      "[2.0, ZeroDivisionError('division by zero')]",
    ]);
  });

  it("accepts asyncio.EventLoop as the loop factory", () => {
    const code = `
import asyncio

async def main():
    await asyncio.sleep(0)
    print("ran")

asyncio.run(main(), loop_factory=asyncio.EventLoop)
`;
    expect(run(code)).toEqual(["ran"]);
  });

  it("numbers unnamed tasks from 1 in every run", () => {
    const code = `
import asyncio

async def job():
    print(asyncio.current_task().get_name())

async def main():
    await job()
    await asyncio.create_task(job())
    await asyncio.create_task(job(), name="named")

asyncio.run(main())
`;
    run(code);
    lines = [];
    expect(run(code)).toEqual(["Task-1", "Task-2", "named"]);
  });

  it("reports what a program left behind in its own run", () => {
    const failed = run(`
import asyncio

async def fail():
    raise ValueError("boom")

tasks = []

async def main():
    tasks.append(asyncio.create_task(fail()))
    await asyncio.sleep(0)

asyncio.run(main())
`).join("\n");
    expect(failed).toContain("Task exception was never retrieved");
    expect(failed).toContain("ValueError: boom");

    lines = [];
    const pending = run(`
import asyncio

async def tick():
    try:
        await asyncio.sleep(10)
    finally:
        print("stopped")

loop = asyncio.new_event_loop()
task = loop.create_task(tick())
loop.run_until_complete(asyncio.sleep(0))
`).join("\n");
    expect(pending).toContain("stopped");
    expect(pending).toContain("Task was destroyed but it is pending!");

    lines = [];
    expect(run("import gc\ngc.collect()\nprint('clean')")).toEqual(["clean"]);
  });

  it("starts each run fresh", () => {
    run(`
import asyncio, time
asyncio.set_event_loop(asyncio.new_event_loop())
asyncio.run = asyncio.sleep = None
time.sleep = None
`);
    const code = `
import asyncio

async def main():
    await asyncio.sleep(0.001)
    print("ran")

try:
    asyncio.get_event_loop()
except RuntimeError:
    print("no loop")
asyncio.run(main())
`;
    expect(run(code)).toEqual(["no loop", "ran"]);
  });
});
