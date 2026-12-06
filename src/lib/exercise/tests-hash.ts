import { createHash } from "node:crypto";
import type { TestCase } from "./harness";

/**
 * SHA-256 (hex) of one language's hidden tests. The page carries the hash of
 * the tests it runs, so the server can spot an attempt from an outdated tab,
 * and each saved attempt stores it. Server only.
 */
export function testsHash(tests: readonly TestCase[]): string {
  return createHash("sha256")
    .update(JSON.stringify(tests.map(({ name, code }) => [name, code])))
    .digest("hex");
}
