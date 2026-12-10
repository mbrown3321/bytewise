"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { ExerciseLesson } from "@/lib/exercise/attempts";

const ExerciseLessonContext = createContext<ExerciseLesson | undefined>(
  undefined,
);

/**
 * Tells the exercises and quiz questions inside which lesson they're in, so
 * Checks and answers can be saved and restored. Outside one, they save
 * nothing.
 */
export function ExerciseLessonProvider({
  lesson,
  children,
}: {
  lesson: ExerciseLesson;
  children: ReactNode;
}) {
  return (
    <ExerciseLessonContext value={lesson}>{children}</ExerciseLessonContext>
  );
}

export function useExerciseLesson(): ExerciseLesson | undefined {
  return useContext(ExerciseLessonContext);
}
