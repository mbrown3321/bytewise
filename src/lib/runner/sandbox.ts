/**
 * Defense in depth for the runner workers: lesson code has no reason to touch
 * the network or storage, and a worker shares the site's origin (and so its
 * cookies). Python reaches these through its `js` module.
 */
const BLOCKED_GLOBALS = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "importScripts",
  "indexedDB",
  "caches",
  "Worker",
  "BroadcastChannel",
  "WebTransport",
] as const;

/** Makes `scope[name]` permanently undefined. */
export function blockGlobal(scope: object, name: string): void {
  try {
    Object.defineProperty(scope, name, {
      value: undefined,
      configurable: false,
      writable: false,
    });
  } catch {
    // Non-configurable in this engine, or already blocked; leave it.
  }
}

export function lockDown(scope: object): void {
  for (const name of BLOCKED_GLOBALS) blockGlobal(scope, name);
}
