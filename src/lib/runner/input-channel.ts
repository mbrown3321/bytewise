import type { RunOptions } from "./types";

/**
 * A one-slot mailbox in a SharedArrayBuffer that lets a runner worker block
 * on Python's `input()` or JavaScript's `prompt()` (Atomics.wait) until the
 * main thread writes the answer. Needs cross-origin isolation, without which
 * SharedArrayBuffer isn't available.
 *
 * Layout: Int32 [0] = state, Int32 [1] = byte length, then the UTF-8 answer.
 */

const STATE = 0;
const LENGTH = 1;
const HEADER_BYTES = 8;

const WAITING = 0;
const ANSWERED = 1;
/** The program can't get an answer (no onInput, or it failed); input() raises. */
const REFUSED = 2;

/** Room for the answer; longer answers are cut at a character boundary. */
export const INPUT_BUFFER_BYTES = 64 * 1024;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function createInputBuffer(): SharedArrayBuffer {
  return new SharedArrayBuffer(HEADER_BYTES + INPUT_BUFFER_BYTES);
}

function header(buffer: SharedArrayBuffer) {
  return new Int32Array(buffer, 0, 2);
}

/** Main thread: delivers the answer (or null to refuse) and wakes the worker. */
export function writeInput(
  buffer: SharedArrayBuffer,
  text: string | null,
): void {
  const view = header(buffer);
  if (text !== null) {
    // Browsers' encodeInto rejects shared views, so encode into a scratch
    // buffer (UTF-8 takes at most 3 bytes per UTF-16 unit) and copy.
    const scratch = new Uint8Array(
      Math.min(text.length * 3, INPUT_BUFFER_BYTES),
    );
    const { written } = encoder.encodeInto(text, scratch);
    new Uint8Array(buffer, HEADER_BYTES).set(scratch.subarray(0, written));
    Atomics.store(view, LENGTH, written);
  }
  Atomics.store(view, STATE, text === null ? REFUSED : ANSWERED);
  Atomics.notify(view, STATE);
}

/** The least time a run gets back after an answer, so it can't time out the moment it resumes. */
export const MIN_RESUME_MS = 100;

/**
 * Main thread: a run's time limit, which stops while the program waits for
 * the reader. `relay` stops the clock, asks `onInput` for the answer to
 * `prompt` (refusing when there's no `onInput` or it fails), delivers it, and
 * restarts the clock. It resolves with an error message if the answer
 * couldn't be delivered, since the worker would otherwise wait forever.
 * Nothing is delivered once `isDone()`, as the run has already ended.
 */
export function createRunClock(
  timeoutMs: number,
  onTimeout: () => void,
  isDone: () => boolean,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let remaining = timeoutMs;
  let startedAt = 0;

  const start = () => {
    startedAt = Date.now();
    timer = setTimeout(onTimeout, Math.max(remaining, MIN_RESUME_MS));
  };
  const stop = () => clearTimeout(timer);

  async function relay(
    buffer: SharedArrayBuffer,
    prompt: string,
    onInput: RunOptions["onInput"],
  ) {
    stop();
    remaining -= Date.now() - startedAt;
    const text = (await onInput?.(prompt).catch(() => null)) ?? null;
    if (isDone()) return undefined;
    try {
      writeInput(buffer, text);
    } catch (err) {
      return `Couldn't pass the input to the program: ${String(err)}`;
    }
    start();
    return undefined;
  }

  return { start, stop, relay };
}

/**
 * Worker: blocks until the main thread answers, then resets the slot for the
 * next `input()` or `prompt()`. Returns null if the answer was refused.
 */
export function waitForInput(buffer: SharedArrayBuffer): string | null {
  const view = header(buffer);
  Atomics.wait(view, STATE, WAITING);
  const state = Atomics.load(view, STATE);
  const length = Atomics.load(view, LENGTH);
  Atomics.store(view, STATE, WAITING);
  if (state === REFUSED) return null;
  // TextDecoder can't read a shared view, so copy the bytes out first.
  return decoder.decode(new Uint8Array(buffer, HEADER_BYTES, length).slice());
}
