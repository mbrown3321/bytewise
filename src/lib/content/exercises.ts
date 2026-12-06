import { createHash } from "node:crypto";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import { createProcessor } from "@mdx-js/mdx";
import remarkGfm from "remark-gfm";
import type { Nodes, Root } from "mdast";
import type { TestCase } from "@/lib/exercise/harness";
import type { CodeLanguage } from "./code-languages";
import { type LessonSummary, readLessonSource } from "./loader";
import { remarkExercise } from "./remark-exercise";

/** An exercise's hidden tests per language, as the server knows them. */
export type ExerciseTests = Record<CodeLanguage, TestCase[]>;

/**
 * The exercises in a lesson's MDX, by id, in document order. Compiles with
 * the same remark plugins as the page (compileLesson), so ids and tests
 * match what readers are checked against.
 */
export function parseExercises(
  source: string,
  path = "lesson",
): Map<string, ExerciseTests> {
  let tree: Root | undefined;
  createProcessor({
    remarkPlugins: [
      remarkGfm,
      remarkExercise,
      () => (root: Root) => {
        tree = root;
      },
    ],
  }).processSync({ value: source, path });

  const exercises = new Map<string, ExerciseTests>();
  (function walk(node: Nodes) {
    const jsx = node as MdxJsxFlowElement;
    if (jsx.type === "mdxJsxFlowElement" && jsx.name === "Exercise") {
      const attr = (el: MdxJsxFlowElement, name: string) =>
        el.attributes.find(
          (a) => a.type === "mdxJsxAttribute" && a.name === name,
        )?.value as string | undefined;
      const tests: ExerciseTests = { python: [], javascript: [] };
      for (const child of jsx.children) {
        const marker = child as MdxJsxFlowElement;
        if (marker.name !== "ExerciseCode" || attr(marker, "kind") !== "test")
          continue;
        tests[attr(marker, "language") as CodeLanguage].push({
          name: attr(marker, "name") ?? "",
          code: attr(marker, "code") ?? "",
        });
      }
      exercises.set(attr(jsx, "id")!, tests);
      return;
    }
    if ("children" in node) node.children.forEach(walk);
  })(tree!);
  return exercises;
}

const cache = new Map<string, Map<string, ExerciseTests>>();

/** A curriculum lesson's exercises; cached outside development. */
export function getLessonExercises(
  lesson: LessonSummary,
): Map<string, ExerciseTests> {
  const cached = cache.get(lesson.file);
  if (cached) return cached;
  const exercises = parseExercises(
    readLessonSource(lesson),
    `content/${lesson.file}`,
  );
  if (process.env.NODE_ENV !== "development") cache.set(lesson.file, exercises);
  return exercises;
}

/** SHA-256 (hex) of one language's hidden tests, stored with each attempt. */
export function testsHash(tests: readonly TestCase[]): string {
  return createHash("sha256")
    .update(JSON.stringify(tests.map(({ name, code }) => [name, code])))
    .digest("hex");
}
