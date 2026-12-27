import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Where lessons say their JavaScript programs live, as stack traces show it. */
export const JAVASCRIPT_FILE = "/home/you/hello.js";

const TIMEOUT_MS = 10_000;

const here = path.dirname(new URL(import.meta.url).pathname);

// Loaded before the program with --require: the site's console formatting,
// and prompt() answered from the expected output, which it reads from the
// environment.
const PREAMBLE = `
const { formatArgs } = require(${JSON.stringify(path.resolve(here, "../../runner/format.ts"))});
const { createAnswerer } = require(${JSON.stringify(path.join(here, "answers.ts"))});
const print = (stream) => (...args) => process[stream].write(formatArgs(args) + "\\n");
console.log = console.info = console.debug = print("stdout");
console.warn = console.error = print("stderr");
const answer = createAnswerer(process.env.BYTEWISE_EXPECTED ?? "");
globalThis.prompt = (message = "") => {
  const shown = String(message);
  const text = answer(shown);
  if (text === undefined)
    throw new Error("The expected output has no answer for " + shown);
  process.stdout.write(shown + text + "\\n");
  return text;
};
`;

/** Whether a line that isn't indented uses await, which CommonJS rejects. */
const hasTopLevelAwait = (code: string) => /^(?!\s).*\bawait\b/m.test(code);

/**
 * Cleans up Node's error output so it reads as if the program ran from
 * JAVASCRIPT_FILE: no frames from Node's internals (none at all unless the
 * expected output shows some), line numbers relative to the program, and no
 * "Node.js v24" footer.
 */
export function cleanNodeOutput(
  output: string,
  {
    file,
    lineOffset,
    keepFrames,
  }: { file: string; lineOffset: number; keepFrames: boolean },
): string {
  const ours = JAVASCRIPT_FILE;
  let text = output.replaceAll(file, ours);
  text = keepFrames
    ? text.replace(/\n {4}at (?![^\n]*\/home\/you\/hello\.js)[^\n]*/g, "")
    : text.replace(/\n {4}at [^\n]*/g, "");
  if (lineOffset)
    text = text.replace(
      /\/home\/you\/hello\.js:(\d+)/g,
      (_, line: string) => `${ours}:${Number(line) - lineOffset}`,
    );
  return text.replace(/\n\nNode\.js v[\d.]+\n/, "\n");
}

export type JavaScriptRunner = {
  /**
   * Runs `code` the way `node hello.js` would, with the site's console
   * formatting, and returns everything it printed, stdout and stderr in the
   * order written. prompt() takes its answers from `expected`. Code with
   * top-level await (or `async`) runs in an async function.
   */
  run(code: string, expected?: string, options?: { async?: boolean }): string;
  dispose(): void;
};

export function createJavaScriptRunner(): JavaScriptRunner {
  // The real path, since Node reports symlinks (macOS's /var) resolved.
  const dir = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "bytewise-check-")),
  );
  const file = path.join(dir, "hello.js");
  const preamble = path.join(dir, "preamble.cjs");
  const outputFile = path.join(dir, "output.txt");
  fs.writeFileSync(preamble, PREAMBLE);

  return {
    run(code, expected = "", options = {}) {
      const wrap = options.async || hasTopLevelAwait(code);
      fs.writeFileSync(file, wrap ? `(async () => {\n${code}\n})();\n` : code);
      // One file for both streams keeps them in the order they were written.
      const out = fs.openSync(outputFile, "w");
      let timedOut = false;
      try {
        const result = spawnSync(
          process.execPath,
          ["--require", preamble, file],
          {
            cwd: dir,
            env: {
              ...process.env,
              NODE_NO_WARNINGS: "1",
              BYTEWISE_EXPECTED: expected,
            },
            stdio: ["ignore", out, out],
            timeout: TIMEOUT_MS,
          },
        );
        timedOut = result.signal !== null;
      } finally {
        fs.closeSync(out);
      }
      const output = cleanNodeOutput(fs.readFileSync(outputFile, "utf8"), {
        file,
        lineOffset: wrap ? 1 : 0,
        keepFrames: expected.includes("\n    at "),
      });
      return timedOut
        ? `${output}[stopped after ${TIMEOUT_MS / 1000} seconds]\n`
        : output;
    },
    dispose() {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}
