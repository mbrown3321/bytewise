import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ContentError, loadCollection, readMdxSource } from "./collection";
import { contentTree } from "./test-fixtures";

// The file rules themselves are tested through loadTracks (loader.test.ts)
// and loadCategories (recipes/loader.test.ts); these tests cover what
// loadCollection adds for any collection.

const notesSchema = z.strictObject({
  notes: z.array(z.strictObject({ slug: z.string(), file: z.string() })),
});

const load = (root: string, check?: () => void) =>
  loadCollection({
    root,
    configFile: "notes.json",
    schema: notesSchema,
    kind: "note",
    entries: ({ notes }) =>
      notes.map(({ slug, file }) => ({ name: slug, file })),
    check,
  });

const notes = (...files: string[]) => ({
  "notes.json": {
    notes: files.map((file, i) => ({ slug: `n${i}`, file })),
  },
});

describe("loadCollection", () => {
  it("returns the parsed config", () => {
    const root = contentTree({ ...notes("a.mdx"), "a.mdx": "# A" });
    expect(load(root)).toEqual({ notes: [{ slug: "n0", file: "a.mdx" }] });
    expect(readMdxSource({ file: "a.mdx" }, root)).toBe("# A");
  });

  it("validates the config against the schema, naming the file", () => {
    const root = contentTree({ "notes.json": { notes: [{ slug: "n" }] } });
    expect(() => load(root)).toThrow(ContentError);
    expect(() => load(root)).toThrow(/notes\.json: invalid fields/);
  });

  it("names the collection's kind in file errors", () => {
    const missing = contentTree(notes("a.mdx"));
    expect(() => load(missing)).toThrow(
      /note "n0" points to a\.mdx, which doesn't exist/,
    );

    const unused = contentTree({ ...notes(), "stray.mdx": "# Stray" });
    expect(() => load(unused)).toThrow(/not used by any note in notes\.json/);

    const frontmatter = contentTree({ ...notes("a.mdx"), "a.mdx": "---\n" });
    expect(() => load(frontmatter)).toThrow(
      /note metadata belongs in notes\.json/,
    );
  });

  it("runs the collection's own checks before checking .mdx files", () => {
    const root = contentTree(notes("missing.mdx"));
    const check = vi.fn(() => {
      throw new ContentError("notes.json", "own check");
    });
    expect(() => load(root, check)).toThrow(/own check/);
    expect(check).toHaveBeenCalledWith(
      { notes: [{ slug: "n0", file: "missing.mdx" }] },
      expect.stringMatching(/notes\.json$/),
      [{ name: "n0", file: "missing.mdx" }],
    );
  });
});
