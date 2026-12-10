/// <reference lib="webworker" />
import {
  createConsole,
  createPrompt,
  executeUserCode,
  formatError,
  trackTimers,
} from "./execute";
import type { RunRequest, WorkerMessage } from "./protocol";
import { lockDown } from "./sandbox";

// Each worker runs exactly one program and is then terminated by the runner.
const scope = self as unknown as DedicatedWorkerGlobalScope;
const post = scope.postMessage.bind(scope) as (message: WorkerMessage) => void;

lockDown(scope);

let finished = false;
function finish(error?: string) {
  if (finished) return;
  finished = true;
  post({ type: "done", error });
}

// Errors thrown later from timers or unhandled promise rejections.
scope.addEventListener("error", (event) => {
  event.preventDefault();
  finish(event.error !== undefined ? formatError(event.error) : event.message);
});
scope.addEventListener("unhandledrejection", (event) => {
  event.preventDefault();
  finish(formatError(event.reason));
});

scope.addEventListener("message", async (event: MessageEvent<RunRequest>) => {
  if (event.data?.type !== "run") return;
  const console = createConsole((line) => post({ type: "output", line }));
  Object.defineProperty(scope, "console", {
    value: console,
    configurable: true,
    writable: true,
  });
  const prompt = createPrompt(
    event.data.input,
    (shown) => post({ type: "input", prompt: shown }),
    console.log,
  );
  Object.defineProperty(scope, "prompt", {
    value: prompt,
    configurable: true,
    writable: true,
  });
  const timers = trackTimers(
    scope as unknown as Parameters<typeof trackTimers>[0],
  );
  const error = await executeUserCode(event.data.code);
  // Let pending setTimeout callbacks run; the runner's timeout still applies.
  if (error === undefined) await timers.idle();
  finish(error);
});
