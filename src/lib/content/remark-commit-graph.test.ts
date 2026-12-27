import { describe, expect, it } from "vitest";
import { compileLesson } from "./mdx";

const fence = (meta: string, ...rows: string[]) =>
  ["```commits " + meta, ...rows, "```"].join("\n");

const graph = (...fences: string[]) =>
  ["<CommitGraph>", ...fences, "</CommitGraph>"].join("\n");

const BEFORE = fence("before", "a1 Add the cart (HEAD -> main)");
const AFTER = fence("after", "a1 Add the cart", "b2 Add tests (HEAD -> main)");

const compile = async (source: string) =>
  (await compileLesson(source, "lesson.mdx")).Content;

describe("remarkCommitGraph", () => {
  it("compiles a valid graph", async () => {
    await expect(
      compile(graph(BEFORE, AFTER, fence("after rebase", "c3 Rebased (x)"))),
    ).resolves.toBeTypeOf("function");
  });

  it.each([
    [
      "an error in a fence, at its line",
      `Intro\n\n${graph(BEFORE, fence("after", "a1 One", "b2 ^z9 Two"))}`,
      /lesson\.mdx:9: Commit "b2" names parent "z9"/,
    ],
    ["a graph with no after", graph(BEFORE), /at least one ```commits after/],
    [
      "an after first",
      graph(AFTER, BEFORE),
      /lesson\.mdx:2: .*must be ```commits before/,
    ],
    [
      "two states with one name",
      graph(BEFORE, AFTER, AFTER),
      /two "After" blocks/,
    ],
    [
      "other content in the graph",
      graph(BEFORE, "Some text", AFTER),
      /can hold only ```commits blocks/,
    ],
    [
      "another fence language",
      graph(BEFORE, "```text after\na1 x\n```"),
      /can hold only ```commits blocks/,
    ],
    [
      "attributes",
      graph(BEFORE, AFTER).replace(
        "<CommitGraph>",
        '<CommitGraph states="[]">',
      ),
      /takes no attributes/,
    ],
    [
      "an inline tag",
      `Text <CommitGraph>x</CommitGraph>`,
      /on their own lines/,
    ],
    [
      "a commits fence outside a graph",
      BEFORE,
      /lesson\.mdx:1: Put ```commits blocks inside a <CommitGraph>/,
    ],
  ])("rejects %s", async (_, source, message) => {
    await expect(compile(source)).rejects.toThrow(message);
  });
});
