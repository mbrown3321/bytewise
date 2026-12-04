/** The languages every code example in a lesson is written in, in tab order. */
export const CODE_LANGUAGES = ["python", "javascript"] as const;

export type CodeLanguage = (typeof CODE_LANGUAGES)[number];

export const CODE_LANGUAGE_LABELS: Record<CodeLanguage, string> = {
  python: "Python",
  javascript: "JavaScript",
};

export const isCodeLanguage = (value: unknown): value is CodeLanguage =>
  CODE_LANGUAGES.includes(value as CodeLanguage);
