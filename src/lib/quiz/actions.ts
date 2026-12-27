"use server";

import { refresh } from "next/cache";
import { awardBadges } from "@/achievements/award";
import { getLessonItems } from "@/lib/content/lesson-items";
import { getLesson } from "@/lib/content/loader";
import { isCorrect } from "@/lib/content/quizzes";
import { completeLessonIfDone } from "@/lib/progress/completion";
import { getUserId } from "@/lib/progress/data";
import { createClient } from "@/lib/supabase/server";
import type { ExerciseLesson } from "@/lib/exercise/attempts";

/** One "Check answer", as sent to recordQuizAnswer. */
export type AnswerInput = ExerciseLesson & {
  questionId: string;
  /** Indexes of the chosen options; the server grades them. */
  selected: number[];
  /** The question's keyHash on the page. */
  keyHash: string;
};

export type AnswerResult =
  | { saved: false; error?: string }
  | { saved: true; correct: boolean; lessonCompleted: boolean };

const SAVE_ERROR = "Couldn't save this answer.";
const OUTDATED_ERROR =
  "Not saved: this question has been updated. Refresh the page and answer it again.";

/**
 * Records one "Check answer" of a quiz question for the signed-in reader.
 * Signed out, nothing is saved. The answer is graded here against the
 * curriculum, not taken from the page. A correct answer can earn XP (the
 * database awards it) and, when it finishes the lesson's quizzes and
 * exercises, completes the lesson.
 */
export async function recordQuizAnswer(
  input: AnswerInput,
): Promise<AnswerResult> {
  const lesson = getLesson(input.track, input.module, input.lesson);
  const items = lesson ? await getLessonItems(lesson) : undefined;
  const key = items?.questions.get(input.questionId);
  if (!lesson || !items || !key) {
    return { saved: false, error: "This question no longer exists." };
  }
  // The tab was open while a deploy changed the question.
  if (input.keyHash !== key.hash) {
    return { saved: false, error: OUTDATED_ERROR };
  }
  const { selected } = input;
  if (
    !Array.isArray(selected) ||
    selected.length === 0 ||
    new Set(selected).size !== selected.length ||
    !selected.every(
      (index) => Number.isInteger(index) && index >= 0 && index < key.options,
    )
  ) {
    return { saved: false, error: SAVE_ERROR };
  }

  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) return { saved: false };

  const correct = isCorrect(key, selected);
  const { error } = await supabase.rpc("record_quiz_answer", {
    p_track_slug: lesson.trackSlug,
    p_module_slug: lesson.moduleSlug,
    p_lesson_slug: lesson.slug,
    p_question_id: input.questionId,
    p_selected: selected,
    p_option_count: key.options,
    p_key_hash: key.hash,
    p_correct: correct,
  });
  if (error) {
    if (error.code === "PT429") return { saved: false, error: error.message };
    console.error("Couldn't save a quiz answer:", error.message);
    return { saved: false, error: SAVE_ERROR };
  }
  if (!correct) return { saved: true, correct, lessonCompleted: false };

  // Show the XP from a first correct answer, and the lesson if this completes
  // it, in the page's dynamic parts. They rerender once this action finishes.
  refresh();

  const lessonCompleted = await completeLessonIfDone(
    supabase,
    userId,
    lesson,
    items,
  );
  await awardBadges(supabase, userId);
  return { saved: true, correct, lessonCompleted };
}
