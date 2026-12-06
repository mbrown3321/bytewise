import type { CodeLanguage } from "@/lib/content/code-languages";

/** Matches the 20 KB cap in record_exercise_attempt. */
export const MAX_CODE_BYTES = 20480;

/** Which lesson an exercise is in, by curriculum slugs. */
export type ExerciseLesson = { track: string; module: string; lesson: string };

/** One Check, as sent to recordExerciseAttempt. */
export type AttemptInput = ExerciseLesson & {
  exerciseId: string;
  language: CodeLanguage;
  code: string;
  /** testsHash of the tests that ran, from the page. */
  testsHash: string;
  /** Tests passed; the server knows the total. */
  passed: number;
};
