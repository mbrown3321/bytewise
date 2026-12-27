import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Where lessons say their JavaScript programs live, as stack traces show it. */
export const JAVASCRIPT_FILE = "/home/you/hello.js";

const TIMEOUT_MS = 10_000;

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, "../../../..");

// Loaded before the program with --require: the site's console (its methods,
// formatting, and line cap), and prompt() answered from the expected output,
// which it reads from the environment. It registers the TypeScript import
// hooks itself, since --require runs before any --import.
const PREAMBLE = `
require(${JSON.stringify(path.join(ROOT, "scripts/ts-paths.mjs"))});
const { createConsole } = require(${JSON.stringify(path.resolve(here, "../../runner/execute.ts"))});
const { createAnswerer } = require(${JSON.stringify(path.join(here, "answers.ts"))});
let printed = "";
const console = createConsole(({ stream, text }) => {
  printed += text + "\\n";
  process[stream].write(text + "\\n");
});
Object.defineProperty(globalThis, "console", { value: console, configurable: true, writable: true });
const answer = createAnswerer(process.env.BYTEWISE_EXPECTED ?? "");
globalThis.prompt = (message = "") => {
  const shown = String(message);
  const text = answer(shown, printed);
  if (text === undefined)
    throw new Error("The expected output has no answer for " + shown);
  console.log(shown + text);
  return text;
};
`;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A stack frame: "at name (place)" or "at place", where the place is a
// file:line:column, <anonymous> or native.
const FRAME =
  /\n {4}at (?:[^\n]* )?(?:\([^\n]*:\d+:\d+\)|\(<anonymous>\)|\(native\)|\S+:\d+:\d+)(?=\n|$)/g;
const OUR_LINE = new RegExp(`${escape(JAVASCRIPT_FILE)}:(\\d+)`, "g");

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
  let text = output.replaceAll(file, JAVASCRIPT_FILE);
  text = text.replace(FRAME, (frame) =>
    keepFrames && frame.includes(JAVASCRIPT_FILE) ? frame : "",
  );
  if (lineOffset)
    text = text.replace(
      OUR_LINE,
      (_, line: string) => `${JAVASCRIPT_FILE}:${Number(line) - lineOffset}`,
    );
  return text.replace(/\n\nNode\.js v[\d.]+\n/, "\n");
}

export type JavaScriptRunner = {
  /**
   * Runs `code` the way `node hello.js` would, with the site's console, and
   * returns everything it printed, stdout and stderr in the order written.
   * prompt() takes its answers from `expected`. Like Node, it runs code with
   * top-level await as an ES module; `async` runs it in an async function
   * instead, as the site does.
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
      const wrap = options.async ?? false;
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
        timedOut =
          (result.error as NodeJS.ErrnoException | undefined)?.code ===
          "ETIMEDOUT";
        if (result.error && !timedOut) throw result.error;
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
