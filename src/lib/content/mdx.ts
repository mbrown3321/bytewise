import { compile, run } from "@mdx-js/mdx";
import rehypeShikiFromHighlighter from "@shikijs/rehype/core";
import type { MDXContent } from "mdx/types";
import * as runtime from "react/jsx-runtime";
import {
  createHighlighter,
  createJavaScriptRegexEngine,
  type Highlighter,
} from "shiki";
import {
  LESSON_REMARK_PLUGINS,
  type LessonItems,
  lessonItems,
} from "./lesson-plugins";

// Lessons live in content/ and are found through curriculum.json, not the
// bundler, so they're compiled on the server when a lesson page renders.
// Lesson pages are prerendered, so for known lessons that happens during
// the build. `run` runs the compiled code with `new Function`, which is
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

export type CompiledLesson = {
  /**
   * The body. Render it with `components` holding the custom components
   * lessons may use, such as <Quiz>, <CodeTabs>, <Exercise>, and
   * <CommitGraph>.
   */
  Content: MDXContent;
  /**
   * The lesson's exercises and quiz questions. The server reads the same
   * items without rendering, through readLessonItems: keep any plugin that
   * affects them in LESSON_REMARK_PLUGINS, which both use.
   */
  items: LessonItems;
};

/**
 * Compiles a lesson's MDX in one pass into its body and its items. `path`
 * names the file in error messages. Throws if the lesson breaks a rule of
 * the lesson syntax, such as program code or an exercise that isn't in both
 * Python and JavaScript. Callers that only need the items use
 * readLessonItems, which skips highlighting and running the body.
 */
export async function compileLesson(
  source: string,
  path: string,
): Promise<CompiledLesson> {
  const file = await compile(
    { value: source, path },
    {
      outputFormat: "function-body",
      remarkPlugins: LESSON_REMARK_PLUGINS,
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
  const { default: Content } = await run(file, runtime);
  return { Content, items: lessonItems(file) };
}
