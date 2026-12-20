import type { Parent, RootContent } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import {
  CommitGraphError,
  type GraphState,
  parseCommits,
  stateLabel,
} from "./commit-graph";

/*
 * A before/after picture of history (syntax in ./commit-graph.ts):
 *
 *   <CommitGraph>
 *   ```commits before
 *   a1 Add the cart (HEAD -> main)
 *   ```
 *   ```commits after
 *   a1 Add the cart
 *   b2 Add the checkout page (HEAD -> main)
 *   ```
 *   </CommitGraph>
 *
 * This plugin parses the fences at compile time, so a graph with a mistake
 * fails its test and the build, and hands <CommitGraph> the parsed states as
 * JSON in its `states` attribute. ```commits fences anywhere else are errors.
 */

const COMMITS_LANGUAGE = "commits";

export function remarkCommitGraph() {
  return (tree: Parent, file: { path?: string }) => {
    const path = file.path ?? "lesson";

    function fail(node: RootContent, reason: string, offset = 0): never {
      const start = node.position?.start.line;
      const line = start === undefined ? undefined : start + offset;
      throw new Error(`${path}${line ? `:${line}` : ""}: ${reason}`);
    }

    function parseGraph(node: MdxJsxFlowElement): GraphState[] {
      if (node.attributes.length > 0) {
        fail(node, "<CommitGraph> takes no attributes.");
      }
      const states = node.children.map((child, index) => {
        if (child.type !== "code" || child.lang !== COMMITS_LANGUAGE) {
          fail(child, "<CommitGraph> can hold only ```commits blocks.");
        }
        try {
          return {
            label: stateLabel(child.meta, index === 0),
            commits: parseCommits(child.value),
          };
        } catch (error) {
          if (!(error instanceof CommitGraphError)) throw error;
          // Fence lines are counted from 1, below the opening ```.
          fail(child, error.message, error.line);
        }
      });
      if (states.length < 2) {
        fail(
          node,
          "<CommitGraph> needs a ```commits before block and at least one ```commits after block.",
        );
      }
      const labels = states.map((state) => state.label);
      const repeated = labels.find((l, i) => labels.indexOf(l) !== i);
      if (repeated) {
        fail(
          node,
          `<CommitGraph> has two "${repeated}" blocks. Name them apart, like \`\`\`commits after merge.`,
        );
      }
      return states;
    }

    function walk(parent: Parent) {
      for (const node of parent.children) {
        if (node.type === "mdxJsxTextElement" && node.name === "CommitGraph") {
          fail(
            node,
            "Put <CommitGraph> and its closing tag on their own lines.",
          );
        }
        if (node.type === "mdxJsxFlowElement" && node.name === "CommitGraph") {
          const states = parseGraph(node);
          node.attributes = [
            {
              type: "mdxJsxAttribute",
              name: "states",
              value: JSON.stringify(states),
            },
          ];
          node.children = [];
        } else if (node.type === "code" && node.lang === COMMITS_LANGUAGE) {
          fail(node, "Put ```commits blocks inside a <CommitGraph>.");
        } else if ("children" in node) {
          walk(node);
        }
      }
    }

    walk(tree);
  };
}
