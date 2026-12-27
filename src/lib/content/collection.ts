import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

// Lessons (content/curriculum.json) and recipes (recipes/recipes.json) are
// both collections: a JSON config file listing entries, each with an .mdx
// body in the same folder. loadCollection applies the rules they share (a
// valid config, bodies that exist, have no frontmatter and are used once,
// and no stray .mdx files); each loader adds its own checks.

export class ContentError extends Error {
  constructor(file: string, message: string) {
    super(`${file}: ${message}`);
    this.name = "ContentError";
  }
}

/** An entry with an .mdx body, named for errors. */
export type CollectionEntry = { name: string; file: string };

export type CollectionOptions<
  T extends z.ZodType,
  E extends CollectionEntry = CollectionEntry,
> = {
  /** The collection's folder, e.g. content/. */
  root: string;
  /** The config file's name inside root, e.g. "curriculum.json". */
  configFile: string;
  schema: T;
  /** What an entry is ("lesson"), for errors. */
  kind: string;
  /** Every entry with an .mdx body. */
  entries: (config: z.output<T>) => E[];
  /**
   * The collection's own checks, run before the .mdx files are checked.
   * `file` is the config file's path, for errors.
   */
  check?: (config: z.output<T>, file: string, entries: E[]) => void;
};

/**
 * Reads and validates a collection's config file and its .mdx bodies,
 * returning the parsed config. Throws a ContentError.
 */
export function loadCollection<
  T extends z.ZodType,
  E extends CollectionEntry = CollectionEntry,
>({
  root,
  configFile,
  schema,
  kind,
  entries,
  check,
}: CollectionOptions<T, E>): z.output<T> {
  const file = path.join(root, configFile);
  const config = parseJsonFile(file, schema);
  const list = entries(config);
  check?.(config, file, list);
  checkMdxFiles(root, file, list, kind);
  return config;
}

/**
 * An entry's MDX body, read when its page renders (the manifest doesn't hold
 * bodies), so edits show up in development.
 */
export function readMdxSource(entry: { file: string }, root: string): string {
  // next.config.ts ships the .mdx files with the server, so tracing can skip
  // this.
  const file = path.join(/*turbopackIgnore: true*/ root, entry.file);
  return fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8");
}

/** Reads a JSON file and validates it, naming the file in any error. */
export function parseJsonFile<T extends z.ZodType>(
  file: string,
  schema: T,
): z.output<T> {
  let raw: string;
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new ContentError(file, "not found");
    }
    throw new ContentError(file, `can't read (${(error as Error).message})`);
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    throw new ContentError(file, `invalid JSON (${(error as Error).message})`);
  }
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new ContentError(
      file,
      `invalid fields\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}

/** Throws if two of `items` share a slug. `where` names their parent. */
export function assertUnique(
  file: string,
  items: { slug: string }[],
  kind: string,
  where: string,
) {
  const seen = new Set<string>();
  for (const { slug } of items) {
    if (seen.has(slug)) {
      throw new ContentError(
        file,
        `duplicate ${kind} slug "${slug}" in ${where}`,
      );
    }
    seen.add(slug);
  }
}

/**
 * Checks the .mdx bodies a config file (`file`, e.g. curriculum.json) lists:
 * each must exist, hold no frontmatter, and be used by one entry, and every
 * .mdx file under root must belong to an entry. `kind` names an entry
 * ("lesson") in errors.
 */
function checkMdxFiles(
  root: string,
  file: string,
  entries: CollectionEntry[],
  kind: string,
) {
  // Matching against this list, not the filesystem, keeps lookups
  // case-sensitive on macOS too, so local runs agree with Linux CI.
  const mdxFiles = listMdxFiles(root);
  const onDisk = new Set(mdxFiles);
  const configName = path.basename(file);
  const referenced = new Map<string, string>();

  for (const entry of entries) {
    const other = referenced.get(entry.file);
    if (other) {
      throw new ContentError(
        file,
        `${kind}s "${other}" and "${entry.name}" both use ${entry.file}`,
      );
    }
    referenced.set(entry.file, entry.name);

    if (!onDisk.has(entry.file)) {
      const match = mdxFiles.find(
        (mdx) => mdx.toLowerCase() === entry.file.toLowerCase(),
      );
      throw new ContentError(
        file,
        `${kind} "${entry.name}" points to ${entry.file}, which doesn't exist` +
          (match ? ` (did you mean ${match}? names are case-sensitive)` : ""),
      );
    }
    const full = path.join(root, entry.file);
    // Allow a byte-order mark or blank lines before the opening fence.
    if (/^\uFEFF?\s*---\r?\n/.test(fs.readFileSync(full, "utf8"))) {
      throw new ContentError(
        full,
        `remove the frontmatter; ${kind} metadata belongs in ${configName}`,
      );
    }
  }

  for (const mdx of mdxFiles) {
    if (!referenced.has(mdx)) {
      throw new ContentError(
        path.join(root, mdx),
        `not used by any ${kind} in ${configName}`,
      );
    }
  }
}

/**
 * All .mdx files under root, as posix paths relative to it. Follows
 * symlinks, stopping at a folder that is already on the current path so
 * loops end, and skips hidden entries like editor or tool folders.
 */
function listMdxFiles(
  root: string,
  dir = "",
  ancestors: string[] = [],
): string[] {
  const full = path.join(root, dir);
  const real = fs.realpathSync(full);
  if (ancestors.includes(real)) return [];
  const chain = [...ancestors, real];

  return fs.readdirSync(full, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".")) return [];
    const rel = path.posix.join(dir, entry.name);
    const type = entry.isSymbolicLink() ? linkTarget(root, rel) : entry;
    if (type?.isDirectory()) return listMdxFiles(root, rel, chain);
    return type?.isFile() && entry.name.endsWith(".mdx") ? [rel] : [];
  });
}

/** What a symlink points to, or undefined for a broken link. */
function linkTarget(root: string, rel: string) {
  const full = path.join(root, rel);
  try {
    return fs.statSync(full, { throwIfNoEntry: false });
  } catch (error) {
    throw new ContentError(
      full,
      `can't follow symlink (${(error as Error).message})`,
    );
  }
}
