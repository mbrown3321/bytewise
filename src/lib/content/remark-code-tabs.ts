import type { Code, Parent, RootContent } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import {
  CODE_LANGUAGE_LABELS,
  CODE_LANGUAGES,
  type CodeLanguage,
} from "./code-languages";

/*
 * Every code example in a lesson comes in Python and JavaScript:
 *
 *   <CodeTabs>
 *   ```python
 *   print("Hi")
 *   ```
 *   ```js
 *   console.log("Hi");
 *   ```
 *   </CodeTabs>
 *
 * This plugin enforces that at compile time, so a lesson that breaks the rule
 * fails its test and the build:
 * - A fence in a program language (anything not in NEUTRAL_LANGUAGES) must be
 *   inside a <CodeTabs>. Neutral fences may stand anywhere.
 * - A <CodeTabs> holds only fences: exactly one Python (python/py) and one
 *   JavaScript (javascript/js) fence, plus any neutral fences that name their
 *   language after the fence language (```text python), such as output that
 *   differs between the two. They follow that language's code and show in
 *   its tab, in order. Fence languages are case-sensitive, as in Shiki.
 *
 * - <CodeTabs> takes one optional attribute, `type` with no value
 *   (<CodeTabs type>), which makes the example a type-along exercise.
 *
 * It also regroups the fences into one <CodePanel language="…" code="…"> per
 * language, so <CodeTabs> receives already-highlighted panels along with the
 * program's source for the editor.
 */

/**
 * Fence languages allowed outside <CodeTabs>: not program code, or code shown
 * for its own sake, where Python and JavaScript versions would miss the point.
 * A fence with no language counts as text.
 */
export const NEUTRAL_LANGUAGES: ReadonlySet<string> = new Set([
  // Plain text and program output
  "text",
  "txt",
  "plain",
  "plaintext",
  // Shell commands and sessions
  "sh",
  "bash",
  "zsh",
  "shell",
  "shellscript",
  "console",
  "shellsession",
  // Data and markup
  "json",
  "jsonc",
  "yaml",
  "yml",
  "toml",
  "csv",
  "diff",
  "markdown",
  "md",
  "html",
  "css",
  "sql",
  // Build files
  "dockerfile",
  // Front-end framework components, which can't be written in Python
  "jsx",
  "vue",
  "angular-ts",
  // C and assembly, for lessons on what happens below Python and JavaScript
  "c",
  "asm",
]);

const PROGRAM_LANGUAGES: Record<string, CodeLanguage> = {
  python: "python",
  py: "python",
  javascript: "javascript",
  js: "javascript",
};

/**
 * Lessons written before code tabs, allowed to have single-language code
 * until they're converted.
 * TODO: every lesson is converted; delete this list and the option.
 */
export const SINGLE_LANGUAGE_LESSONS: ReadonlySet<string> = new Set<string>([]);

const isNeutral = (lang: string | null | undefined) =>
  !lang || NEUTRAL_LANGUAGES.has(lang);

/** The program language a fence language names (python/py, javascript/js), if any. */
export const programLanguage = (word: string | null | undefined) =>
  word ? PROGRAM_LANGUAGES[word] : undefined;

export function remarkCodeTabs({
  allowSingleLanguage = SINGLE_LANGUAGE_LESSONS,
}: {
  /** Lesson paths (as in error messages) exempt from the bare-fence rule. */
  allowSingleLanguage?: ReadonlySet<string>;
} = {}) {
  return (tree: Parent, file: { path?: string }) => {
    const path = file.path ?? "lesson";
    const exempt = allowSingleLanguage.has(path);

    function fail(node: RootContent, reason: string): never {
      const line = node.position?.start.line;
      throw new Error(`${path}${line ? `:${line}` : ""}: ${reason}`);
    }

    function checkAttributes(tabs: MdxJsxFlowElement) {
      for (const attribute of tabs.attributes) {
        if (attribute.type !== "mdxJsxAttribute" || attribute.name !== "type") {
          const name =
            attribute.type === "mdxJsxAttribute"
              ? `\`${attribute.name}\``
              : "spread";
          fail(
            tabs,
            `<CodeTabs> takes only the \`type\` attribute, not ${name}.`,
          );
        }
        if (attribute.value !== null && attribute.value !== undefined) {
          fail(
            tabs,
            "Write the type-along attribute without a value: <CodeTabs type>.",
          );
        }
      }
    }

    function groupIntoPanels(tabs: MdxJsxFlowElement) {
      checkAttributes(tabs);
      const panels: Record<CodeLanguage, Code[]> = {
        python: [],
        javascript: [],
      };
      const seen = new Set<CodeLanguage>();

      for (const child of tabs.children) {
        if (child.type !== "code") {
          fail(child, "<CodeTabs> can hold only fenced code blocks.");
        }
        const program = programLanguage(child.lang);
        if (program) {
          if (seen.has(program)) {
            fail(
              child,
              `<CodeTabs> has more than one ${CODE_LANGUAGE_LABELS[program]} code block.`,
            );
          }
          seen.add(program);
          panels[program].push(child);
        } else if (isNeutral(child.lang)) {
          const lang = child.lang ?? "text";
          const target = programLanguage(child.meta?.split(/\s+/)[0]);
          if (!target) {
            fail(
              child,
              `A \`${lang}\` block inside <CodeTabs> must name the tab it belongs to, like \`\`\`${lang} python or \`\`\`${lang} js. Move shared blocks outside <CodeTabs>.`,
            );
          }
          if (!seen.has(target)) {
            fail(
              child,
              `Put the ${CODE_LANGUAGE_LABELS[target]} code before its \`${lang}\` block.`,
            );
          }
          panels[target].push(child);
        } else {
          fail(
            child,
            `<CodeTabs> holds Python and JavaScript code, not \`${child.lang}\`.`,
          );
        }
      }

      for (const lang of CODE_LANGUAGES) {
        if (!seen.has(lang)) {
          fail(
            tabs,
            `<CodeTabs> needs a ${CODE_LANGUAGE_LABELS[lang]} code block.`,
          );
        }
      }

      tabs.children = CODE_LANGUAGES.map((lang): MdxJsxFlowElement => ({
        type: "mdxJsxFlowElement",
        name: "CodePanel",
        attributes: [
          { type: "mdxJsxAttribute", name: "language", value: lang },
          // The program fence comes first in its panel.
          {
            type: "mdxJsxAttribute",
            name: "code",
            value: panels[lang][0].value,
          },
        ],
        children: panels[lang],
      }));
    }

    function walk(parent: Parent) {
      for (const node of parent.children) {
        const isJsx =
          node.type === "mdxJsxFlowElement" ||
          node.type === "mdxJsxTextElement";
        if (isJsx && node.name === "CodePanel") {
          fail(
            node,
            "<CodePanel> is internal. Put fences directly in <CodeTabs>.",
          );
        }
        if (node.type === "mdxJsxTextElement" && node.name === "CodeTabs") {
          fail(node, "Put <CodeTabs> and its closing tag on their own lines.");
        }
        if (node.type === "mdxJsxFlowElement" && node.name === "CodeTabs") {
          groupIntoPanels(node);
        } else if (node.type === "code") {
          if (!exempt && !isNeutral(node.lang)) {
            fail(
              node,
              `\`${node.lang}\` code must be in a <CodeTabs> with both a Python and a JavaScript version.`,
            );
          }
        } else if ("children" in node) {
          walk(node);
        }
      }
    }

    walk(tree);
  };
}
