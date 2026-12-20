import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { type GraphState, parseCommits } from "@/lib/content/commit-graph";
import { CommitGraph } from "./commit-graph";

const states: GraphState[] = [
  {
    label: "Before",
    commits: parseCommits(
      [
        "a1 Add the cart",
        "b2 Fix the total (HEAD -> main, origin/main)",
        "c3 ^a1 Start search (search)",
      ].join("\n"),
    ),
  },
  {
    label: "After merge",
    commits: parseCommits(
      [
        "a1 Add the cart",
        "b2 Fix the total (origin/main)",
        "c3 ^a1 Start search (search)",
        "d4 ^b2 ^c3 Merge branch 'search' (HEAD -> main)",
        "e5 Lost work",
      ].join("\n"),
    ),
  },
];

const renderGraph = () =>
  render(<CommitGraph states={JSON.stringify(states)} />);

describe("CommitGraph", () => {
  it("lists each state's commits newest first, as text", () => {
    renderGraph();
    const before = screen.getByRole("list", { name: "Before" });
    expect(
      within(before)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "c3Start search, parent a1search,",
      "b2Fix the totalHEAD → main,origin/main,",
      "a1Add the cart",
    ]);
  });

  it("describes merges and unreachable commits", () => {
    renderGraph();
    const items = within(
      screen.getByRole("list", { name: "After merge" }),
    ).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("e5Lost work, unreachable");
    expect(items[1]).toHaveTextContent(
      "d4Merge branch 'search', merges b2 and c3HEAD → main,",
    );
  });

  it("hides the drawing from screen readers", () => {
    const { container } = renderGraph();
    const svgs = container.querySelectorAll("svg");
    expect(svgs).toHaveLength(2);
    svgs.forEach((svg) => expect(svg).toHaveAttribute("aria-hidden", "true"));
    // One dot per commit, one line per parent.
    expect(svgs[1].querySelectorAll("circle")).toHaveLength(5);
    expect(svgs[1].querySelectorAll("path")).toHaveLength(5);
  });

  it("routes a merge's line down its second parent's lane, past other commits", () => {
    // d4 sits in c3's lane; its line to b2 must not run through c3's dot.
    const merge: GraphState[] = [
      states[0],
      {
        label: "After",
        commits: parseCommits(
          [
            "a1 Root",
            "b2 Main work (HEAD -> main)",
            "c3 ^a1 Feature",
            "d4 ^c3 ^b2 Merge main into feature (feature)",
          ].join("\n"),
        ),
      },
    ];
    const { container } = render(
      <CommitGraph states={JSON.stringify(merge)} />,
    );
    const paths = [
      ...container.querySelectorAll("svg")[1].querySelectorAll("path"),
    ];
    // d4 is at lane 1 (x 26), row 0 (y 16); b2 at lane 0 (x 10), row 2 (y 80).
    // The line curves into lane 0 by the next row, then runs straight down.
    expect(paths.map((p) => p.getAttribute("d"))).toContain(
      "M 26 16 C 26 32 10 32 10 48 V 80",
    );
  });
});
