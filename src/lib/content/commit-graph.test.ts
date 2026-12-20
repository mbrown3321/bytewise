import { describe, expect, it } from "vitest";
import {
  CommitGraphError,
  layoutCommits,
  parseCommits,
  stateLabel,
} from "./commit-graph";

const lines = (...rows: string[]) => rows.join("\n");

function errorOf(source: string) {
  try {
    parseCommits(source);
  } catch (error) {
    if (error instanceof CommitGraphError) return error;
    throw error;
  }
  throw new Error("expected a CommitGraphError");
}

describe("parseCommits", () => {
  it("reads ids, messages, parents, and refs", () => {
    expect(
      parseCommits(
        lines(
          "a1 Add the cart",
          "b2 Fix (the) total (HEAD -> main, origin/main)",
          "c3 ^a1 Start search (search)",
          "d4 ^b2 ^c3 Merge branch 'search'",
          "",
          "e5' Detached work (tmp)",
        ),
      ),
    ).toEqual([
      { id: "a1", message: "Add the cart", parents: [], refs: [] },
      {
        id: "b2",
        message: "Fix (the) total",
        parents: ["a1"],
        refs: [
          { name: "main", head: true },
          { name: "origin/main", head: false },
        ],
      },
      {
        id: "c3",
        message: "Start search",
        parents: ["a1"],
        refs: [{ name: "search", head: false }],
      },
      {
        id: "d4",
        message: "Merge branch 'search'",
        parents: ["b2", "c3"],
        refs: [],
      },
      {
        id: "e5'",
        message: "Detached work",
        parents: ["d4"],
        refs: [{ name: "tmp", head: false }],
      },
    ]);
  });

  it("accepts a detached HEAD", () => {
    expect(parseCommits("a1 Add the cart (HEAD)")[0].refs).toEqual([
      { name: "HEAD", head: true },
    ]);
  });

  it.each([
    ["", undefined, /at least one commit/],
    ["a1", 1, /an id and a message/],
    ["a1 One\na1 Two", 2, /"a1" appears twice/],
    ["a-1 One", 1, /isn't a commit id/],
    ["a1 One\nb2 ^c3 Two", 2, /parent "c3"/],
    ["a1 One\nb2 ^ Two", 2, /parent "\^"/],
    ["a1 One\nb2 ^a1 ^a1 Two", 2, /two different ones/],
    ["a1 One\nb2 Two\nc3 Three\nd4 ^a1 ^b2 ^c3 Four", 4, /two different/],
    ["a1 One (main, main)", 1, /"main" appears more than once/],
    ["a1 One (HEAD -> main)\nb2 Two (HEAD)", 2, /"HEAD" appears more/],
    ["a1 One (main,)", 1, /"" isn't a ref/],
    ["a1 One (HEAD -> HEAD)", 1, /isn't a ref/],
    ["a1 One (my branch)", 1, /"my branch" isn't a ref/],
    ["a1 (HEAD -> main)", 1, /needs a message before its refs/],
  ])("rejects %j", (source, line, message) => {
    const error = errorOf(source);
    expect(error.message).toMatch(message);
    expect(error.line).toBe(line);
  });
});

describe("stateLabel", () => {
  it("names before and after states", () => {
    expect(stateLabel("before", true)).toBe("Before");
    expect(stateLabel("after", false)).toBe("After");
    expect(stateLabel(" after  rebase ", false)).toBe("After rebase");
  });

  it("requires before first and after later", () => {
    expect(() => stateLabel("after", true)).toThrow(
      /must be ```commits before/,
    );
    expect(() => stateLabel(null, true)).toThrow(CommitGraphError);
    expect(() => stateLabel("before", false)).toThrow(/```commits after/);
    expect(() => stateLabel("later", false)).toThrow(CommitGraphError);
  });
});

describe("layoutCommits", () => {
  const place = (source: string) =>
    layoutCommits(parseCommits(source)).commits.map(
      ({ id, row, lane, reachable }) => ({ id, row, lane, reachable }),
    );

  it("puts the newest commit on top and marks commits no ref reaches", () => {
    // b2 is off HEAD's line, so it branches off to the side.
    expect(place(lines("a1 One (HEAD -> main)", "b2 Two"))).toEqual([
      { id: "b2", row: 0, lane: 1, reachable: false },
      { id: "a1", row: 1, lane: 0, reachable: true },
    ]);
  });

  it("keeps the branch HEAD is on in the first lane", () => {
    const graph = lines(
      "a1 Base",
      "b2 Old (main)",
      "c3 ^a1 New (HEAD -> feature)",
    );
    expect(place(graph)).toEqual([
      { id: "c3", row: 0, lane: 0, reachable: true },
      { id: "b2", row: 1, lane: 1, reachable: true },
      { id: "a1", row: 2, lane: 0, reachable: true },
    ]);
  });

  it("gives later children of a commit new lanes, and draws merges", () => {
    const layout = layoutCommits(
      parseCommits(
        lines(
          "a1 Base",
          "b2 Side (side)",
          "c3 ^a1 Other (other)",
          "d4 ^b2 ^c3 Merge",
        ),
      ),
    );
    expect(layout.lanes).toBe(2);
    expect(layout.commits.map((c) => [c.id, c.lane])).toEqual([
      ["d4", 0],
      ["c3", 1],
      ["b2", 0],
      ["a1", 0],
    ]);
    expect(layout.edges).toEqual([
      {
        from: { row: 2, lane: 0 },
        to: { row: 3, lane: 0 },
        reachable: true,
        merge: false,
      },
      {
        from: { row: 1, lane: 1 },
        to: { row: 3, lane: 0 },
        reachable: true,
        merge: false,
      },
      {
        from: { row: 0, lane: 0 },
        to: { row: 2, lane: 0 },
        reachable: false,
        merge: false,
      },
      {
        from: { row: 0, lane: 0 },
        to: { row: 1, lane: 1 },
        reachable: false,
        merge: true,
      },
    ]);
  });
});
