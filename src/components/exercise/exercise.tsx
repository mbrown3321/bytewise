/*
 * A coding exercise in a lesson. The remark plugin in
 * lib/content/remark-exercise.ts documents the authoring format, checks it,
 * and turns the starter and test fences into <ExerciseCode> markers. <Exercise>
 * reads those markers and its <Hint>s on the server and hands plain props to
 * the interactive ExerciseClient; everything else is the prompt.
 */
import { Children, isValidElement, type ReactNode } from "react";
import type { CodeLanguage } from "@/lib/content/code-languages";
import { ExerciseClient } from "./exercise-client";
import type { ExerciseCode as Code } from "./use-exercise";

type ExerciseCodeProps = {
  language: CodeLanguage;
  kind: "starter" | "test";
  name?: string;
  code: string;
  /** On starters: the hash of the language's tests, from remarkExercise. */
  testsHash?: string;
};

// Markers that <Exercise> reads; they never render themselves.
export const ExerciseCode: (props: ExerciseCodeProps) => never = () => {
  throw new Error("<ExerciseCode> must be inside an <Exercise>.");
};

export const Hint: (props: { children: ReactNode }) => never = () => {
  throw new Error("<Hint> must be inside an <Exercise>.");
};

export function Exercise({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  const code: Record<CodeLanguage, Code> = {
    python: { starter: "", tests: [], testsHash: "" },
    javascript: { starter: "", tests: [], testsHash: "" },
  };
  const hints: ReactNode[] = [];
  const prompt: ReactNode[] = [];
  let markers = 0;

  for (const child of Children.toArray(children)) {
    if (
      isValidElement<ExerciseCodeProps>(child) &&
      child.type === ExerciseCode
    ) {
      markers++;
      const { language, kind, name, code: source, testsHash } = child.props;
      if (kind === "starter") {
        code[language].starter = source;
        code[language].testsHash = testsHash ?? "";
      } else {
        code[language].tests.push({ name: name ?? "", code: source });
      }
    } else if (
      isValidElement<{ children: ReactNode }>(child) &&
      child.type === Hint
    ) {
      hints.push(child.props.children);
    } else {
      prompt.push(child);
    }
  }
  if (markers === 0) {
    throw new Error(
      "<Exercise> must be compiled with the remark-exercise plugin.",
    );
  }

  return (
    <ExerciseClient id={id} code={code} hints={hints}>
      {prompt}
    </ExerciseClient>
  );
}
