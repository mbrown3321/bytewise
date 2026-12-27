// Lets Node run this repo's TypeScript directly (`node --import
// ./scripts/ts-paths.mjs file.ts`), as Node strips the types itself: resolves
// the `@/` alias to src/ and extensionless relative imports to .ts files,
// the way the bundler and tsconfig.json do.
import { existsSync, statSync } from "node:fs";
import { registerHooks } from "node:module";

const root = new URL("../", import.meta.url).href;
const src = new URL("src/", root).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    const ours =
      context.parentURL?.startsWith(root) &&
      !context.parentURL.includes("/node_modules/");
    if (ours) {
      const url = specifier.startsWith("@/")
        ? new URL(specifier.slice(2), src)
        : specifier.startsWith(".")
          ? new URL(specifier, context.parentURL)
          : undefined;
      // A folder resolves to its index.ts, as the bundler does.
      if (url && !statSync(url, { throwIfNoEntry: false })?.isFile()) {
        for (const suffix of [".ts", ".tsx", "/index.ts"]) {
          const candidate = new URL(url.href + suffix);
          if (existsSync(candidate))
            return nextResolve(candidate.href, context);
        }
      }
      if (url) return nextResolve(url.href, context);
    }
    return nextResolve(specifier, context);
  },
});
