import { type CompileOptions, createProcessor } from "@mdx-js/mdx";
import remarkGfm from "remark-gfm";
import type { VFile } from "vfile";
import { remarkCodeTabs } from "./remark-code-tabs";
import { remarkCommitGraph } from "./remark-commit-graph";
import { type ExerciseItem, remarkExercise } from "./remark-exercise";
import { type QuizAnswerKey, remarkQuiz } from "./remark-quiz";

/**
 * The remark plugins every lesson (and git recipe) is compiled with, by the
 * page, the server, and `npm run check:content` alike. No Shiki or React
 * here, so the content checker can load it.
 */
export const LESSON_REMARK_PLUGINS = [
  remarkGfm,
  // First: it takes the program fences out of exercises.
  remarkExercise,
  // Before remarkCodeTabs, which rejects ```commits.
  remarkCommitGraph,
  remarkCodeTabs,
  remarkQuiz,
] satisfies CompileOptions["remarkPlugins"];

/**
 * What the server checks a reader's work against: a lesson's exercises and
 * quiz questions, each by id in document order.
 */
export type LessonItems = {
  exercises: Map<string, ExerciseItem>;
  questions: Map<string, QuizAnswerKey>;
};

/** The items LESSON_REMARK_PLUGINS recorded while compiling `file`. */
export const lessonItems = (file: VFile): LessonItems => ({
  exercises: file.data.exercises ?? new Map(),
  questions: file.data.questions ?? new Map(),
});

/**
 * A lesson's items, from its MDX run through LESSON_REMARK_PLUGINS without
 * compiling it into a component: what the server needs, minus the page's
 * highlighting and rendering. Throws, as the page would, if the lesson breaks
 * a rule of the lesson syntax. `path` names the file in error messages.
 */
export const readLessonItems = (source: string, path: string): LessonItems =>
  lessonItems(
    createProcessor({ remarkPlugins: LESSON_REMARK_PLUGINS }).processSync({
      value: source,
      path,
    }),
  );
