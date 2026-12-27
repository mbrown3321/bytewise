import { createProcessor } from "@mdx-js/mdx";
import type { Code, Nodes, Parent, Root } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import remarkGfm from "remark-gfm";
import type { TestCase } from "@/lib/exercise/harness";
import type { CodeLanguage } from "./code-languages";
import { remarkCodeTabs } from "./remark-code-tabs";
import { remarkCommitGraph } from "./remark-commit-graph";
import { remarkExercise } from "./remark-exercise";
import { remarkQuiz } from "./remark-quiz";

/*
 * The runnable code in a lesson, for `npm run check:content`
 * (scripts/check-content.ts): every <CodeTabs> example with the output the
 * lesson says it prints, and every <Exercise> with its starter code and hidden
 * tests. Read with the page's own remark plugins, so the checker sees exactly
 * what readers run.
 */

export type Example = {
  /** The line of the <CodeTabs> tag. */
  line: number;
  code: Record<CodeLanguage, string>;
  /**
   * The output each language should print: its own output fence
   * (```text python), or else the shared ```text fence right after the
   * <CodeTabs>. Missing when the lesson shows none.
   */
  expected: Partial<Record<CodeLanguage, string>>;
};

export type ExerciseCode = {
  id: string;
  /** The line of the <Exercise> tag. */
  line: number;
  starter: Record<CodeLanguage, string>;
  tests: Record<CodeLanguage, TestCase[]>;
};

export type LessonCode = { examples: Example[]; exercises: ExerciseCode[] };

const attribute = (element: MdxJsxFlowElement, name: string) => {
  const found = element.attributes.find(
    (a) => a.type === "mdxJsxAttribute" && a.name === name,
  );
  return typeof found?.value === "string" ? found.value : undefined;
};

const isElement = (node: Nodes, name: string): node is MdxJsxFlowElement =>
  node.type === "mdxJsxFlowElement" && node.name === name;

/**
 * A plain fence (```text, or no language at all), which after a <CodeTabs> is
 * both languages' output.
 */
const isSharedOutput = (node: Nodes | undefined): node is Code =>
  node?.type === "code" && (!node.lang || node.lang === "text") && !node.meta;

function readExample(tabs: MdxJsxFlowElement, next: Nodes | undefined) {
  const code: Partial<Record<CodeLanguage, string>> = {};
  const expected: Example["expected"] = {};
  for (const panel of tabs.children) {
    if (!isElement(panel, "CodePanel")) continue;
    const language = attribute(panel, "language") as CodeLanguage;
    code[language] = attribute(panel, "code") ?? "";
    // The panel's first fence is the program; any others are its output.
    const outputs = panel.children.slice(1) as Code[];
    if (outputs.length > 0)
      expected[language] = outputs.map((fence) => fence.value).join("\n");
  }
  if (isSharedOutput(next)) {
    expected.python ??= next.value;
    expected.javascript ??= next.value;
  }
  return {
    line: tabs.position?.start.line ?? 0,
    code: code as Example["code"],
    expected,
  };
}

function readExercise(exercise: MdxJsxFlowElement): ExerciseCode {
  const starter: Partial<Record<CodeLanguage, string>> = {};
  const tests: ExerciseCode["tests"] = { python: [], javascript: [] };
  for (const marker of exercise.children) {
    if (!isElement(marker, "ExerciseCode")) continue;
    const language = attribute(marker, "language") as CodeLanguage;
    const code = attribute(marker, "code") ?? "";
    if (attribute(marker, "kind") === "starter") starter[language] = code;
    else tests[language].push({ name: attribute(marker, "name") ?? "", code });
  }
  return {
    id: attribute(exercise, "id") ?? "",
    line: exercise.position?.start.line ?? 0,
    starter: starter as ExerciseCode["starter"],
    tests,
  };
}

/**
 * The examples and exercises in a lesson's MDX, in document order. Throws, as
 * the page would, if the lesson breaks the <CodeTabs> or <Exercise> rules.
 */
export function readLessonCode(source: string, path = "lesson"): LessonCode {
  let tree: Root | undefined;
  createProcessor({
    remarkPlugins: [
      remarkGfm,
      remarkExercise,
      remarkCommitGraph,
      remarkCodeTabs,
      remarkQuiz,
      () => (root: Root) => {
        tree = root;
      },
    ],
  }).processSync({ value: source, path });

  const result: LessonCode = { examples: [], exercises: [] };
  (function walk(parent: Parent) {
    parent.children.forEach((node, i) => {
      if (isElement(node, "CodeTabs")) {
        result.examples.push(readExample(node, parent.children[i + 1]));
      } else {
        if (isElement(node, "Exercise"))
          result.exercises.push(readExercise(node));
        // An exercise's prompt and hints can hold examples too.
        if ("children" in node) walk(node);
      }
    });
  })(tree!);
  return result;
}
