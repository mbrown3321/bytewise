import { evaluate } from "@mdx-js/mdx";
import rehypeShikiFromHighlighter from "@shikijs/rehype/core";
import type { MDXContent } from "mdx/types";
import * as runtime from "react/jsx-runtime";
import remarkGfm from "remark-gfm";
import {
  createHighlighter,
  createJavaScriptRegexEngine,
  type Highlighter,
} from "shiki";
import { remarkCodeTabs } from "./remark-code-tabs";
import { remarkCommitGraph } from "./remark-commit-graph";
import { remarkExercise } from "./remark-exercise";
import { remarkQuiz } from "./remark-quiz";

// Lessons live in content/ and are found through curriculum.json, not the
// bundler, so they're compiled on the server when a lesson page renders.
// Lesson pages are prerendered, so for known lessons that happens during
// the build. `evaluate` runs the compiled code with `new Function`, which is
// fine here because lessons are trusted files from this repo.

let highlighter: Promise<Highlighter> | undefined;

/** One highlighter for all lessons; grammars load as lessons use them. */
function getHighlighter() {
  highlighter ??= createHighlighter({
    themes: ["github-light", "github-dark"],
    langs: [],
    // Shiki's JavaScript engine needs no WebAssembly. Forgiving mode skips
    // the rare grammar patterns it can't translate instead of throwing.
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  }).catch((error) => {
    // Let the next lesson try again instead of reusing the failure.
    highlighter = undefined;
    throw error;
  });
  return highlighter;
}

/**
 * Compiles a lesson's MDX body into a component. `path` names the file in
 * error messages. Render the result with `components` holding the custom
 * components lessons may use, such as <Quiz>, <CodeTabs>, <Exercise>, and
 * <CommitGraph>.
 * Throws if a lesson has program code or an exercise that isn't in both
 * Python and JavaScript.
 */
export async function compileLesson(
  source: string,
  path: string,
): Promise<MDXContent> {
  const { default: Content } = await evaluate(
    { value: source, path },
    {
      ...runtime,
      // remarkExercise first: it takes the program fences out of exercises.
      // remarkCommitGraph before remarkCodeTabs, which rejects ```commits.
      remarkPlugins: [
        remarkGfm,
        remarkExercise,
        remarkCommitGraph,
        remarkCodeTabs,
        remarkQuiz,
      ],
      rehypePlugins: [
        [
          rehypeShikiFromHighlighter,
          await getHighlighter(),
          {
            // Colors render as light-dark(), which follows the page's
            // color-scheme, so dark mode needs no extra CSS.
            themes: { light: "github-light", dark: "github-dark" },
            defaultColor: "light-dark()",
            // Load grammars on first use. An unknown language fails the
            // build instead of silently rendering plain text.
            lazy: true,
            // Fences without a language still get the code block styling.
            defaultLanguage: "text",
          },
        ],
      ],
    },
  );
  return Content;
}
