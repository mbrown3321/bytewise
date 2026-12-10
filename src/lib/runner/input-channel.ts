/**
 * A one-slot mailbox in a SharedArrayBuffer that lets the Python worker block
 * on `input()` (Atomics.wait) until the main thread writes the answer. Needs
 * cross-origin isolation, without which SharedArrayBuffer isn't available.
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

/**
 * Worker: blocks until the main thread answers, then resets the slot for the
 * next `input()`. Returns null if the answer was refused.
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
