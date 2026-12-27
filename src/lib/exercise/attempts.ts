import type { CodeLanguage } from "@/lib/content/code-languages";

/** Matches the 20 KB cap in record_exercise_attempt. */
export const MAX_CODE_BYTES = 20480;

/**
 * Which lesson an exercise is in: its id, which saved work is read by, and
 * its curriculum slugs, which it's still written by (MAT-279).
 */
export type ExerciseLesson = {
  id: string;
  track: string;
  module: string;
  lesson: string;
};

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
