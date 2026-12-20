import clsx from "clsx";
import {
  type GraphEdge,
  type GraphLayout,
  type GraphState,
  layoutCommits,
  type PlacedCommit,
} from "@/lib/content/commit-graph";

// Rows are ROW px tall in both the SVG and the list beside it, so each dot
// lines up with its commit's text.
const ROW = 32;
const LANE = 16;
const PAD = 10;
const DOT = 5;

/** Lane colors, from the theme so they follow light and dark mode. */
const LANE_COLORS = ["var(--accent)", "var(--success)", "var(--muted)"];

const laneColor = (lane: number) => LANE_COLORS[lane % LANE_COLORS.length];
const x = (lane: number) => PAD + lane * LANE;
const y = (row: number) => ROW / 2 + row * ROW;

/**
 * The line from a commit to its parent. A first-parent line between lanes
 * runs straight down the child's lane, which is new so has nothing older in
 * it, and curves into the parent's lane just above it. A merge's line to its
 * second parent curves out of the merge's lane at once and runs straight
 * down the parent's lane, so neither crosses other commits' dots.
 */
function edgePath({ from, to, merge }: GraphEdge) {
  const [x1, y1, x2, y2] = [x(from.lane), y(from.row), x(to.lane), y(to.row)];
  if (from.lane === to.lane) return `M ${x1} ${y1} V ${y2}`;
  if (merge) {
    const bend = y1 + ROW;
    return `M ${x1} ${y1} C ${x1} ${y1 + ROW / 2} ${x2} ${y1 + ROW / 2} ${x2} ${bend} V ${y2}`;
  }
  const bend = y2 - ROW;
  return `M ${x1} ${y1} V ${bend} C ${x1} ${bend + ROW / 2} ${x2} ${bend + ROW / 2} ${x2} ${y2}`;
}

function GraphLines({ commits, edges, lanes }: GraphLayout) {
  const width = x(lanes - 1) + PAD;
  const height = commits.length * ROW;
  return (
    <svg
      aria-hidden="true"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0"
    >
      {edges.map((edge, index) => (
        <path
          key={index}
          d={edgePath(edge)}
          fill="none"
          stroke={laneColor(Math.max(edge.from.lane, edge.to.lane))}
          strokeWidth={2}
          strokeDasharray={edge.reachable ? undefined : "3 3"}
          opacity={edge.reachable ? 1 : 0.6}
        />
      ))}
      {commits.map((commit) => (
        <circle
          key={commit.id}
          cx={x(commit.lane)}
          cy={y(commit.row)}
          r={DOT}
          fill={commit.reachable ? laneColor(commit.lane) : "var(--background)"}
          stroke={commit.reachable ? laneColor(commit.lane) : "var(--muted)"}
          strokeWidth={2}
          strokeDasharray={commit.reachable ? undefined : "2 2"}
        />
      ))}
    </svg>
  );
}

/** What a screen reader needs that the lines show: where a commit branches or merges. */
function parentNote(commit: PlacedCommit, below: PlacedCommit | undefined) {
  if (commit.parents.length === 2) {
    return `, merges ${commit.parents.join(" and ")}`;
  }
  const [parent] = commit.parents;
  return parent !== undefined && parent !== below?.id
    ? `, parent ${parent}`
    : "";
}

function CommitRow({
  commit,
  below,
}: {
  commit: PlacedCommit;
  below: PlacedCommit | undefined;
}) {
  return (
    <li
      className={clsx(
        "flex items-center gap-2 whitespace-nowrap",
        !commit.reachable && "text-muted",
      )}
      style={{ height: ROW }}
    >
      <code className="font-mono text-xs text-muted">{commit.id}</code>
      <span>{commit.message}</span>
      <span className="sr-only">{parentNote(commit, below)}</span>
      {commit.refs.map((ref) => (
        <span
          key={ref.name}
          className={clsx(
            "rounded-full border px-2 font-mono text-xs leading-5",
            ref.head
              ? "border-accent bg-accent-soft text-accent"
              : "border-border text-foreground",
          )}
        >
          {ref.head && ref.name !== "HEAD" ? `HEAD → ${ref.name}` : ref.name}
          <span className="sr-only">,</span>
        </span>
      ))}
      {!commit.reachable && (
        <span className="text-xs italic">
          <span className="sr-only">, </span>unreachable
        </span>
      )}
    </li>
  );
}

function StatePanel({ state }: { state: GraphState }) {
  const layout = layoutCommits(state.commits);
  return (
    <div className="max-w-full min-w-0 rounded-lg border border-border bg-surface p-3">
      <p aria-hidden="true" className="mb-1 text-sm font-medium text-muted">
        {state.label}
      </p>
      <div className="flex gap-2 overflow-x-auto text-sm">
        <GraphLines {...layout} />
        <ol aria-label={state.label} className="min-w-0">
          {layout.commits.map((commit, index) => (
            <CommitRow
              key={commit.id}
              commit={commit}
              below={layout.commits[index + 1]}
            />
          ))}
        </ol>
      </div>
    </div>
  );
}

/**
 * Before/after pictures of a branch's history, newest commit at the top.
 * `states` is JSON from remarkCommitGraph, which has already validated it;
 * lessons write the graph as ```commits fences instead.
 */
export function CommitGraph({ states }: { states: string }) {
  const parsed = JSON.parse(states) as GraphState[];
  return (
    <figure className="not-prose my-6 flex flex-wrap gap-3">
      <figcaption className="sr-only">
        Commit graph, newest commit first
      </figcaption>
      {parsed.map((state) => (
        <StatePanel key={state.label} state={state} />
      ))}
    </figure>
  );
}
