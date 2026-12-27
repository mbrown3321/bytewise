// Validates content/ and recipes/ and writes the content manifest that the
// server reads (src/lib/manifest). Run by predev, prebuild, pretypecheck, and
// pretest; a content error fails them with the file and the problem.
//
//   npm run content:manifest

import fs from "node:fs";
import path from "node:path";
import { buildManifest, toJson } from "@/lib/manifest/build";

const OUT = path.join(
  import.meta.dirname,
  "../src/lib/manifest/manifest.generated.json",
);

try {
  const json = JSON.stringify(toJson(buildManifest()));
  // Unchanged output keeps its timestamp, so watchers don't rebuild.
  const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
  if (json !== current) fs.writeFileSync(OUT, json);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
