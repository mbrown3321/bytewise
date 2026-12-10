// Copies the Pyodide runtime from node_modules into public/pyodide/<version>/
// so the Python runner loads it from our own origin (MAT-110). Runs before
// `next dev` and `next build`; the copy is gitignored.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "node_modules", "pyodide");
const { version } = JSON.parse(
  readFileSync(join(source, "package.json"), "utf8"),
);
const target = join(root, "public", "pyodide");
const versioned = join(target, version);

// The files loadPyodide fetches for the core interpreter and standard library.
const FILES = [
  "pyodide.mjs",
  "pyodide.asm.mjs",
  "pyodide.asm.wasm",
  "python_stdlib.zip",
  "pyodide-lock.json",
];

// Matching sizes also catch a copy that was cut short, which would otherwise
// be served with an immutable cache header.
const upToDate = (file) => {
  const copy = join(versioned, file);
  return (
    existsSync(copy) &&
    statSync(copy).size === statSync(join(source, file)).size
  );
};

if (!FILES.every(upToDate)) {
  // Drop other versions so stale copies don't pile up.
  rmSync(target, { recursive: true, force: true });
  mkdirSync(versioned, { recursive: true });
  for (const file of FILES) cpSync(join(source, file), join(versioned, file));
  console.log(`Copied Pyodide ${version} to public/pyodide/${version}/`);
}
