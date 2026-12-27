import type { Parent, RootContent } from "mdast";
import type { MdxJsxAttribute, MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import type { VFile } from "vfile";
import {
  CODE_LANGUAGE_LABELS,
  CODE_LANGUAGES,
  type CodeLanguage,
} from "./code-languages";
import { MAX_TEST_NAME_CHARS, type TestCase } from "@/lib/exercise/harness";
import { testsHash } from "@/lib/exercise/tests-hash";
import { compiles } from "@/lib/runner/execute";
import { programLanguage } from "./remark-code-tabs";

/*
 * A coding exercise, written in both Python and JavaScript like every code
 * example. The reader works in their chosen language:
 *
 *   <Exercise id="sum-list">
 *
 *   Write `total(numbers)`, which returns the sum of a list.
 *
 *   ```python starter
 *   def total(numbers):
 *       pass
 *   ```
 *   ```python test empty list
 *   assert_equal(total([]), 0)
 *   ```
 *   ```js starter
 *   function total(numbers) {}
 *   ```
 *   ```js test empty list
 *   assertEqual(total([]), 0);
 *   ```
 *
 *   <Hint>Start with a running total of 0.</Hint>
 *
 *   </Exercise>
 *
 * A Python or JavaScript fence in an <Exercise> is its starter code
 * (`starter`, exactly one per language) or a hidden test (`test <name>`, at
 * least one per language). Anything else, such as prose, neutral fences, and
 * <Hint>s, is the exercise's prompt and hints. This plugin enforces that at
 * compile time, along with ids that are unique in the lesson and slug-shaped,
 * and turns the fences into <ExerciseCode> markers holding the raw code, so
 * they're never highlighted and <Exercise> can pass them to the runner. Each
 * starter marker also gets `testsHash`, the hash of that language's tests.
 * It runs before remarkCodeTabs, which then sees no program fences here.
 *
 * It records each exercise in `file.data.exercises`, so the server checks
 * attempts against exactly what the page runs.
 */

/** An exercise as the server and the content checker know it. */
export type ExerciseItem = {
  /** The line of the <Exercise> tag. */
  line: number;
  starter: Record<CodeLanguage, string>;
  /** The hidden tests, in order. */
  tests: Record<CodeLanguage, TestCase[]>;
  /** testsHash of each language's tests, as the page sends it. */
  testsHash: Record<CodeLanguage, string>;
};

declare module "vfile" {
  interface DataMap {
    /** Each exercise by id, in document order. */
    // globalThis: inside this module, `Map` is vfile's source-map type.
    exercises: globalThis.Map<string, ExerciseItem>;
  }
}

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Marker elements lessons can't write themselves. */
const INTERNAL = new Set(["ExerciseCode"]);

export function remarkExercise() {
  return (tree: Parent, file: VFile) => {
    const path = file.path ?? "lesson";
    const exercises = new Map<string, ExerciseItem>();

    function fail(node: RootContent, reason: string): never {
      const line = node.position?.start.line;
      throw new Error(`${path}${line ? `:${line}` : ""}: ${reason}`);
    }

    function readId(exercise: MdxJsxFlowElement): string {
      let id: string | undefined;
      for (const attribute of exercise.attributes) {
        if (attribute.type !== "mdxJsxAttribute" || attribute.name !== "id") {
          const name =
            attribute.type === "mdxJsxAttribute" ? attribute.name : "{...}";
          fail(
            exercise,
            name === "lang"
              ? "<Exercise> takes no `lang`: write starter code and tests in both Python and JavaScript."
              : `<Exercise> has an unknown attribute \`${name}\`. It takes only \`id\`.`,
          );
        }
        if (typeof attribute.value !== "string") {
          fail(
            exercise,
            '<Exercise> needs a plain string `id`, like id="sum-list".',
          );
        }
        id = attribute.value;
      }
      if (id === undefined) fail(exercise, "<Exercise> needs an `id`.");
      if (!ID.test(id)) {
        fail(
          exercise,
          `Exercise id "${id}" must be lowercase letters and digits joined by hyphens.`,
        );
      }
      if (exercises.has(id))
        fail(exercise, `Two exercises in this lesson have the id "${id}".`);
      return id;
    }

    function marker(attributes: Record<string, string>): MdxJsxFlowElement {
      return {
        type: "mdxJsxFlowElement",
        name: "ExerciseCode",
        attributes: Object.entries(attributes).map(
          ([name, value]): MdxJsxAttribute => ({
            type: "mdxJsxAttribute",
            name,
            value,
          }),
        ),
        children: [],
      };
    }

    function transform(exercise: MdxJsxFlowElement) {
      const id = readId(exercise);
      const item: ExerciseItem = {
        line: exercise.position?.start.line ?? 0,
        starter: { python: "", javascript: "" },
        tests: { python: [], javascript: [] },
        testsHash: { python: "", javascript: "" },
      };
      const { tests } = item;
      const starters: Partial<Record<CodeLanguage, MdxJsxFlowElement>> = {};

      exercise.children = exercise.children.map((child) => {
        if (child.type !== "code") {
          // A <Hint> counts only as the exercise's direct child; walk its
          // content, and anything else as a whole, to reject nested ones.
          const isHint =
            child.type === "mdxJsxFlowElement" && child.name === "Hint";
          walk(
            isHint ? child : ({ type: "root", children: [child] } as Parent),
            true,
          );
          return child;
        }
        const language = programLanguage(child.lang);
        if (!language) return child;
        const label = CODE_LANGUAGE_LABELS[language];
        const [kind = "", ...rest] = (child.meta ?? "").trim().split(/\s+/);
        if (kind === "starter" && rest.length === 0) {
          if (starters[language])
            fail(child, `<Exercise> has more than one ${label} starter.`);
          item.starter[language] = child.value;
          return (starters[language] = marker({
            language,
            kind,
            code: child.value,
          }));
        }
        if (kind === "test") {
          const name = rest.join(" ");
          if (!name)
            fail(
              child,
              `Name the test: \`\`\`${child.lang} test <what it checks>.`,
            );
          if (name.length > MAX_TEST_NAME_CHARS) {
            fail(
              child,
              `Test names can be at most ${MAX_TEST_NAME_CHARS} characters.`,
            );
          }
          // JavaScript tests are checked here so a broken test can't blame
          // the reader. Python can't be parsed at build time.
          if (language === "javascript" && !compiles(child.value)) {
            fail(child, `The JavaScript test "${name}" has a syntax error.`);
          }
          if (tests[language].some((test) => test.name === name)) {
            fail(child, `<Exercise> has two ${label} tests named "${name}".`);
          }
          tests[language].push({ name, code: child.value });
          return marker({ language, kind, name, code: child.value });
        }
        return fail(
          child,
          `A ${label} block in an <Exercise> must be \`\`\`${child.lang} starter or \`\`\`${child.lang} test <name>.`,
        );
      });

      for (const language of CODE_LANGUAGES) {
        const label = CODE_LANGUAGE_LABELS[language];
        const starter = starters[language];
        if (!starter)
          fail(exercise, `<Exercise> needs a ${label} starter block.`);
        if (tests[language].length === 0)
          fail(exercise, `<Exercise> needs at least one ${label} test.`);
        item.testsHash[language] = testsHash(tests[language]);
        starter.attributes.push({
          type: "mdxJsxAttribute",
          name: "testsHash",
          value: item.testsHash[language],
        });
      }
      exercises.set(id, item);
    }

    function walk(parent: Parent, inExercise: boolean) {
      if (!("children" in parent)) return;
      for (const node of parent.children) {
        const isFlow = node.type === "mdxJsxFlowElement";
        const isJsx = isFlow || node.type === "mdxJsxTextElement";
        if (isJsx && node.name && INTERNAL.has(node.name)) {
          fail(
            node,
            `<${node.name}> is internal. Use fences in an <Exercise>.`,
          );
        }
        if (isJsx && node.name === "Exercise") {
          if (!isFlow)
            fail(
              node,
              "Put <Exercise> and its closing tag on their own lines.",
            );
          if (inExercise)
            fail(node, "An <Exercise> can't contain another <Exercise>.");
          transform(node);
        } else if (isJsx && node.name === "Hint") {
          fail(
            node,
            inExercise
              ? "Put each <Hint> directly in its <Exercise>, with its tags on their own lines."
              : "<Hint> belongs inside an <Exercise>.",
          );
        } else if ("children" in node) {
          walk(node, inExercise);
        }
      }
    }

    walk(tree, false);
    file.data.exercises = exercises;
  };
}
