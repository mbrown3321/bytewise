import { describe, expect, it } from "vitest";
import {
  createConsole,
  createPrompt,
  executeUserCode,
  MAX_OUTPUT_LINES,
  NO_PROMPT,
  trackTimers,
} from "./execute";
import { createInputBuffer, writeInput } from "./input-channel";

describe("createPrompt", () => {
  it("shows the message, returns the answer and echoes the exchange", () => {
    const buffer = createInputBuffer();
    const asked: string[] = [];
    const echoed: string[] = [];
    // The answer is already waiting, so prompt() doesn't block.
    writeInput(buffer, "Ada");
    const prompt = createPrompt(
      buffer,
      (shown) => asked.push(shown),
      (text) => echoed.push(text),
    );
    expect(prompt("Name: ")).toBe("Ada");
    expect(asked).toEqual(["Name: "]);
    expect(echoed).toEqual(["Name: Ada"]);
  });

  it("shows an empty prompt when called with no message", () => {
    const buffer = createInputBuffer();
    writeInput(buffer, "x");
    const asked: string[] = [];
    createPrompt(
      buffer,
      (shown) => asked.push(shown),
      () => {},
    )();
    expect(asked).toEqual([""]);
  });

  it("throws when the answer is refused or input isn't available", () => {
    const buffer = createInputBuffer();
    writeInput(buffer, null);
    expect(() =>
      createPrompt(
        buffer,
        () => {},
        () => {},
      )(),
    ).toThrow("prompt() got no answer");
    expect(() =>
      createPrompt(
        undefined,
        () => {},
        () => {},
      )("Name: "),
    ).toThrow(NO_PROMPT);
  });
});

describe("trackTimers", () => {
  function scope() {
    return { setTimeout, clearTimeout, setInterval, clearInterval };
  }

  it("resolves idle after pending timeouts have run", async () => {
    const s = scope();
    const timers = trackTimers(s);
    const ran: number[] = [];
    s.setTimeout(() => ran.push(1), 5);
    s.setTimeout(() => ran.push(2), 10);
    await timers.idle();
    expect(ran).toEqual([1, 2]);
  });

  it("counts cleared timers and intervals as done", async () => {
    const s = scope();
    const timers = trackTimers(s);
    const id = s.setInterval(() => {}, 1);
    s.clearTimeout(s.setTimeout(() => {}, 1000));
    s.setTimeout(() => s.clearInterval(id), 5);
    await expect(timers.idle()).resolves.toBeUndefined();
  });
});
import type { OutputLine } from "./types";

async function run(code: string) {
  const output: OutputLine[] = [];
  // Swap the global console the way the worker does, for the duration of the run.
  const original = globalThis.console;
  globalThis.console = createConsole((line) =>
    output.push(line),
  ) as unknown as Console;
  try {
    return { output, error: await executeUserCode(code) };
  } finally {
    globalThis.console = original;
  }
}

describe("executeUserCode", () => {
  it("captures console output on the right streams", async () => {
    const { output, error } = await run(
      'console.log("hi", 1, [1, 2]);\nconsole.info({ a: undefined });\nconsole.warn("careful");\nconsole.error(new Error("bad"));',
    );
    expect(error).toBeUndefined();
    expect(output).toEqual([
      { stream: "stdout", text: "hi 1 [1, 2]" },
      { stream: "stdout", text: "{ a: undefined }" },
      { stream: "stderr", text: "careful" },
      { stream: "stderr", text: "Error: bad" },
    ]);
  });

  it("supports top-level await", async () => {
    const { output } = await run(
      "const x = await Promise.resolve(42);\nconsole.log(x);",
    );
    expect(output).toEqual([{ stream: "stdout", text: "42" }]);
  });

  it("reports runtime errors with the line in the user's code", async () => {
    const { output, error } = await run('console.log("before");\n\nnull.foo;');
    expect(output).toHaveLength(1);
    expect(error).toMatch(/^TypeError: .* \(line 3\)$/);
  });

  it("reports errors thrown inside functions at the throwing line", async () => {
    const { error } = await run(
      'function f() {\n  throw new RangeError("nope");\n}\nf();',
    );
    expect(error).toBe("RangeError: nope (line 2)");
  });

  it("reports syntax errors with a line number and runs nothing", async () => {
    const { output, error } = await run(
      'console.log("a");\nlet x = ;\nconsole.log("b");',
    );
    expect(output).toEqual([]);
    expect(error).toMatch(/^SyntaxError: .* \(line 2\)$/);
  });

  it("reports a missing closing brace at the last line", async () => {
    const { error } = await run("if (true) {\n  console.log(1);\n");
    expect(error).toMatch(/^SyntaxError: .* \(line 3\)$/);
  });

  it("keeps the runtime line for SyntaxErrors thrown while running", async () => {
    const { error } = await run('const a = 1;\nJSON.parse("{");');
    expect(error).toMatch(/^SyntaxError: .* \(line 2\)$/);
  });

  it("lets user code declare its own console", async () => {
    const { error } = await run("let console = 1;");
    expect(error).toBeUndefined();
  });

  it("stops forwarding output after the line limit", async () => {
    const { output } = await run(
      `for (let i = 0; i < ${MAX_OUTPUT_LINES + 50}; i++) console.log(i);`,
    );
    expect(output).toHaveLength(MAX_OUTPUT_LINES + 1);
    expect(output.at(-1)).toEqual({
      stream: "stderr",
      text: `Output stopped after ${MAX_OUTPUT_LINES} lines.`,
    });
  });

  it("reports thrown non-errors", async () => {
    const { error } = await run('throw "oops";');
    expect(error).toBe('Uncaught "oops"');
  });

  it("doesn't leak variables between runs", async () => {
    await run("var leaked = 1;");
    const { error } = await run("leaked;");
    expect(error).toMatch(/^ReferenceError: leaked is not defined/);
  });
});
