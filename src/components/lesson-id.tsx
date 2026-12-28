"use client";

import { createContext, type ReactNode, useContext } from "react";

const LessonIdContext = createContext<string | undefined>(undefined);

/**
 * Tells the exercises and quiz questions inside which lesson they're in, so
 * Checks and answers can be saved and restored. Outside one, they save
 * nothing.
 */
export function LessonIdProvider({
  lessonId,
  children,
}: {
  lessonId: string;
  children: ReactNode;
}) {
  return <LessonIdContext value={lessonId}>{children}</LessonIdContext>;
}

/** The id of the lesson this is in, if any. */
export function useLessonId(): string | undefined {
  return useContext(LessonIdContext);
}
