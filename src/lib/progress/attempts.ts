import type { CodeLanguage } from "@/lib/content/code-languages";

/** Matches the 20 KB cap on attempts.code. */
export const MAX_CODE_BYTES = 20480;

/** One Check of an exercise or answer to a quiz question, for submitAttempt. */
export type AttemptInput = {
  lessonId: string;
  itemId: string;
  /**
   * What the page checked the work against: the testsHash of the tests that
   * ran, or the question's answerKeyHash.
   */
  contentHash: string;
} & (
  | {
      kind: "exercise";
      language: CodeLanguage;
      code: string;
      /** Whether every test passed. */
      passed: boolean;
    }
  | {
      kind: "question";
      /** Indexes of the chosen options; the server grades them. */
      selected: number[];
    }
);

/** Signed out, nothing is saved and there's no error. */
export type AttemptResult = { saved: true } | { saved: false; error?: string };
