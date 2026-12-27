// Validates content/ and recipes/ and writes the content manifest that the
// server reads (src/lib/manifest). Run by predev, prebuild, pretypecheck, and
// pretest; a content error fails them with the file and the problem.
//
//   npm run content:manifest
//   npm run content:manifest -- --dev
//
// With --dev (predev), a content error is only reported, so `npm run dev`
// still starts and shows it on the page until it's fixed: in development the
// server reads content from disk and needs the file only for its import.

import fs from "node:fs";
import path from "node:path";
import { ContentError } from "@/lib/content/collection";
import { buildManifest, type ManifestJson, toJson } from "@/lib/manifest/build";

const OUT = path.join(
  import.meta.dirname,
  "../src/lib/manifest/manifest.generated.json",
);

const EMPTY: ManifestJson = { tracks: [], categories: [], items: [] };

/**
 * Writes the manifest unless it's unchanged, which keeps its timestamp so
 * watchers don't rebuild. A rename replaces it in one step, so a running
 * `next dev` never reads half a file.
 */
function write(json: string) {
  const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
  if (json === current) return;
  const tmp = `${OUT}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, json);
  fs.renameSync(tmp, OUT);
}

try {
  write(JSON.stringify(toJson(buildManifest())));
} catch (error) {
  // A content error names the file and the problem; anything else is a bug,
  // so show its stack.
  console.error(error instanceof ContentError ? error.message : error);
  if (!process.argv.includes("--dev")) process.exit(1);
  if (!fs.existsSync(OUT)) write(JSON.stringify(EMPTY));
}
