import type { CompileOptions } from "@mdx-js/mdx";
import remarkGfm from "remark-gfm";
import type { VFile } from "vfile";
import { remarkCodeTabs } from "./remark-code-tabs";
import { remarkCommitGraph } from "./remark-commit-graph";
import { type ExerciseItem, remarkExercise } from "./remark-exercise";
import { type QuizAnswerKey, remarkQuiz } from "./remark-quiz";

export type { ExerciseItem, QuizAnswerKey };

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
