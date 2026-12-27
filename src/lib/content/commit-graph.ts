/*
 * Commit graphs: small before/after pictures of history for git recipes and
 * lessons. Each state is a ```commits fence inside a <CommitGraph>, with one
 * commit per line, oldest first:
 *
 *   ```commits before
 *   a1 Add the cart
 *   b2 Add the checkout page (HEAD -> main, origin/main)
 *   c3 ^a1 Start the search box (search)
 *   ```
 *
 * A line is an id (letters and digits, optionally followed by ' marks for a
 * rewritten copy, like c3'), then optional parents written ^id, then the
 * message, then optional refs in parentheses, as `git log --decorate` shows
 * them. A message can't end in parentheses, which would be read as refs.
 * A commit's parent is the line above unless it names parents; two
 * parents make a merge commit. The first fence is `before`; the rest are
 * `after`, optionally with a few words (`after rebase`).
 */

export type GraphRef = {
  /** A branch name, or "HEAD" for a detached HEAD. */
  name: string;
  /** HEAD points here: detached (name "HEAD") or through this branch. */
  head: boolean;
};

export type GraphCommit = {
  id: string;
  message: string;
  /** Ids of earlier commits in the same state; two for a merge. */
  parents: string[];
  refs: GraphRef[];
};

export type GraphState = {
  /** "Before", "After", or "After <words>". */
  label: string;
  /** Oldest first, as written. */
  commits: GraphCommit[];
};

/** A problem in a graph, at a line counted from the fence's first line (1). */
export class CommitGraphError extends Error {
  // Not a parameter property, which Node can't strip (npm run check:content).
  readonly line?: number;

  constructor(message: string, line?: number) {
    super(message);
    this.line = line;
  }
}

const LINE = /^(\S+)((?:\s+\^\S*)*)\s+(.+?)(?:\s+\(([^()]*)\))?\s*$/;
const ID = /^[A-Za-z0-9]+'*$/;
const REF_NAME = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;
const HEAD_ARROW = /^HEAD\s*->\s*(.+)$/;

/** The label a fence's meta names: `before`, `after`, or `after <words>`. */
export function stateLabel(meta: string | null | undefined, first: boolean) {
  const words = (meta ?? "").trim().split(/\s+/).filter(Boolean);
  if (first) {
    if (words.join(" ") !== "before") {
      throw new CommitGraphError(
        "The first ```commits block in a <CommitGraph> must be ```commits before.",
      );
    }
    return "Before";
  }
  if (words[0] !== "after") {
    throw new CommitGraphError(
      "Every ```commits block after the first must be ```commits after, optionally followed by a few words (```commits after rebase).",
    );
  }
  return ["After", ...words.slice(1)].join(" ");
}

function parseRefs(text: string, line: number): GraphRef[] {
  return text.split(",").map((item) => {
    const trimmed = item.trim();
    const arrow = HEAD_ARROW.exec(trimmed);
    const name = arrow ? arrow[1].trim() : trimmed;
    if (name === "HEAD" && !arrow) return { name, head: true };
    if (!REF_NAME.test(name) || name === "HEAD") {
      throw new CommitGraphError(
        `"${trimmed}" isn't a ref. Write branch names, HEAD, or HEAD -> branch, separated by commas.`,
        line,
      );
    }
    return { name, head: Boolean(arrow) };
  });
}

/** Parses one ```commits fence. Throws a CommitGraphError if it's invalid. */
export function parseCommits(source: string): GraphCommit[] {
  const commits: GraphCommit[] = [];
  const ids = new Set<string>();
  // Branch names, plus "HEAD" once HEAD has appeared.
  const refNames = new Set<string>();

  source.split("\n").forEach((raw, index) => {
    const line = index + 1;
    if (!raw.trim()) return;
    const match = LINE.exec(raw.trim());
    if (!match) {
      throw new CommitGraphError(
        "Write a commit as an id and a message, like `a1 Add the cart`.",
        line,
      );
    }
    const [, id, parentText, message, refText] = match;
    if (message.startsWith("(")) {
      throw new CommitGraphError(
        `Commit "${id}" needs a message before its refs.`,
        line,
      );
    }

    if (!ID.test(id)) {
      throw new CommitGraphError(
        `"${id}" isn't a commit id. Use letters and digits, optionally followed by ' (like c3').`,
        line,
      );
    }
    if (ids.has(id)) {
      throw new CommitGraphError(`Commit "${id}" appears twice.`, line);
    }

    const named = [...parentText.matchAll(/\^(\S*)/g)].map((m) => m[1]);
    for (const parent of named) {
      if (!ids.has(parent)) {
        throw new CommitGraphError(
          `Commit "${id}" names parent "${parent || "^"}", which isn't an earlier line.`,
          line,
        );
      }
    }
    if (named.length > 2 || new Set(named).size !== named.length) {
      throw new CommitGraphError(
        `Commit "${id}" can have one parent, or two different ones for a merge.`,
        line,
      );
    }
    const previous = commits.at(-1);
    const parents = named.length > 0 ? named : previous ? [previous.id] : [];

    const refs = refText === undefined ? [] : parseRefs(refText, line);
    for (const key of refs.flatMap((r) =>
      r.head && r.name !== "HEAD" ? ["HEAD", r.name] : [r.name],
    )) {
      if (refNames.has(key)) {
        throw new CommitGraphError(`"${key}" appears more than once.`, line);
      }
      refNames.add(key);
    }

    ids.add(id);
    commits.push({ id, message, parents, refs });
  });

  if (commits.length === 0) {
    throw new CommitGraphError("A ```commits block needs at least one commit.");
  }
  return commits;
}

export type PlacedCommit = GraphCommit & {
  /** 0 is the top row: the newest commit. */
  row: number;
  lane: number;
  /** No branch or HEAD leads to it, as after a reset. */
  reachable: boolean;
};

export type GraphEdge = {
  from: { row: number; lane: number };
  to: { row: number; lane: number };
  /** The child is unreachable, so the line is too. */
  reachable: boolean;
  /** A merge's second parent: the line leaves the merge's lane at once. */
  merge: boolean;
};

export type GraphLayout = {
  /** Newest first. */
  commits: PlacedCommit[];
  edges: GraphEdge[];
  lanes: number;
};

/**
 * Places a state's commits on rows (newest at the top, as in `git log`) and
 * lanes. A commit continues its first parent's lane unless an earlier child
 * already did, in which case it starts a new lane, so line order decides
 * which branch stays straight.
 */
export function layoutCommits(commits: GraphCommit[]): GraphLayout {
  const byId = new Map(commits.map((commit) => [commit.id, commit]));

  const reachable = new Set<string>();
  const visit = (id: string) => {
    if (reachable.has(id)) return;
    reachable.add(id);
    byId.get(id)!.parents.forEach(visit);
  };
  commits.filter((c) => c.refs.length > 0).forEach((c) => visit(c.id));

  // HEAD's first-parent line keeps the first lane, so the branch you're on
  // is the straight one.
  const trunk = new Set<string>();
  let current = commits.find((c) => c.refs.some((ref) => ref.head));
  while (current) {
    trunk.add(current.id);
    current = byId.get(current.parents[0]);
  }

  const lanes = new Map<string, number>();
  const continued = new Set<string>();
  let laneCount = 0;
  for (const commit of commits) {
    const parent = commit.parents[0];
    // A trunk commit's lane goes only to its trunk child.
    const keepsLane =
      parent !== undefined &&
      !continued.has(parent) &&
      (trunk.has(commit.id) || !trunk.has(parent));
    if (keepsLane) {
      continued.add(parent);
      lanes.set(commit.id, lanes.get(parent)!);
    } else {
      lanes.set(commit.id, laneCount++);
    }
  }

  const rows = new Map(
    commits.map((commit, index) => [commit.id, commits.length - 1 - index]),
  );
  const place = (id: string) => ({ row: rows.get(id)!, lane: lanes.get(id)! });

  return {
    commits: commits
      .map((commit) => ({
        ...commit,
        ...place(commit.id),
        reachable: reachable.has(commit.id),
      }))
      .reverse(),
    edges: commits.flatMap((commit) =>
      commit.parents.map((parent, index) => ({
        from: place(commit.id),
        to: place(parent),
        reachable: reachable.has(commit.id),
        merge: index > 0,
      })),
    ),
    lanes: laneCount,
  };
}
