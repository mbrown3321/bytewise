"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { awardBadges } from "@/achievements/award";
import { authHref } from "@/lib/auth/redirect";
import { isCodeLanguage } from "@/lib/content/code-languages";
import type { LessonItems } from "@/lib/content/lesson-plugins";
import { isCorrect } from "@/lib/content/quizzes";
import { lessonHref } from "@/lib/content/urls";
import { getLessonById, getLessonItems } from "@/lib/manifest";
import { OTHER_READER_ERROR } from "@/lib/profile/validation";
import {
  callSetLessonCompleted,
  callSubmitAttempt,
} from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  type AttemptInput,
  type AttemptResult,
  MAX_CODE_BYTES,
} from "./attempts";
import { getUserId } from "./data";

/**
 * Saves one Check of an exercise, or answer to a quiz question, for the
 * signed-in reader. Signed out, nothing is saved, nor if they aren't
 * `readerId`, the reader the work's page belongs to. That's only compared:
 * the id saved is always the session's. The first pass earns XP,
 * and the one that finishes the lesson's exercises and questions completes
 * it, all in one database transaction (submit_attempt).
 *
 * Questions are graded here. Exercises aren't: their tests run in the
 * reader's browser, so `passed` is the browser's word and can be faked.
 * That's accepted, since readers' code never runs on the server; the code is
 * saved, so a pass can be looked at later.
 */
export async function submitAttempt(
  input: AttemptInput,
  readerId: string,
): Promise<AttemptResult> {
  const lesson = getLessonById(input.lessonId);
  if (!lesson) return { saved: false, error: "This lesson no longer exists." };
  const items = getLessonItems(lesson);
  const checked = checkAttempt(input, items);
  if ("error" in checked) return { saved: false, ...checked };

  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) return { saved: false };
  // Someone else signed in after the page loaded.
  if (userId !== readerId) {
    return { saved: false, error: OTHER_READER_ERROR };
  }

  const { error } = await callSubmitAttempt({
    p_user_id: userId,
    p_lesson_id: lesson.id,
    p_item_id: input.itemId,
    p_content_hash: input.contentHash,
    p_lesson_items: lessonItemRows(items),
    ...checked,
  });
  if (error) {
    if (error.code === "PT429") {
      const what = input.kind === "question" ? "answers" : "attempts";
      return {
        saved: false,
        error: `Too many ${what}. Wait a minute and try again.`,
      };
    }
    console.error("Couldn't save an attempt:", error.message);
    return { saved: false, error: saveError(input) };
  }

  if (checked.p_passed) {
    await awardBadges(supabase, userId);
    // Show the XP from a first pass, and the lesson if this completed it, in
    // the page's dynamic parts. They rerender once this action finishes.
    refresh();
  }
  return { saved: true };
}

const saveError = (input: AttemptInput) =>
  input.kind === "question"
    ? "Couldn't save this answer."
    : "Couldn't save this attempt.";

/**
 * The attempt's result and answer as submit_attempt's arguments, or why it
 * can't be saved. The input comes from the browser, so its types are only a
 * claim.
 */
function checkAttempt(input: AttemptInput, items: LessonItems) {
  if (input.kind === "question") {
    const key = items.questions.get(input.itemId);
    if (!key) return { error: "This question no longer exists." };
    // The tab was open while a deploy changed the question.
    if (input.contentHash !== key.hash) {
      return {
        error:
          "Not saved: this question has been updated. Refresh the page and answer it again.",
      };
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
      return { error: saveError(input) };
    }
    return {
      p_kind: input.kind,
      p_selected: selected.toSorted((a, b) => a - b),
      p_passed: isCorrect(key, selected),
    };
  }

  const { language, code, passed } = input;
  const exercise = items.exercises.get(input.itemId);
  if (!exercise || !isCodeLanguage(language)) {
    return { error: "This exercise no longer exists." };
  }
  // The tab was open while a deploy changed the tests.
  if (input.contentHash !== exercise.testsHash[language]) {
    return {
      error:
        "Not saved: this exercise has been updated. Copy your code, refresh the page, and check it again.",
    };
  }
  if (typeof code !== "string" || typeof passed !== "boolean") {
    return { error: saveError(input) };
  }
  if (Buffer.byteLength(code) > MAX_CODE_BYTES) {
    return { error: "Your code is too long to save (20 KB)." };
  }
  return {
    p_kind: "exercise",
    p_language: language,
    p_code: code,
    p_passed: passed,
  };
}

/** Every item the lesson needs done, as submit_attempt takes them. */
const lessonItemRows = ({ exercises, questions }: LessonItems) => [
  // A pass counts in either language, and still does if the tests change.
  ...[...exercises.keys()].map((id) => ({ kind: "exercise", item_id: id })),
  // Only answers to the question as it is now count.
  ...[...questions].map(([id, { hash }]) => ({
    kind: "question",
    item_id: id,
    content_hash: hash,
  })),
];

export type CompletionState = { error?: string };

/**
 * Marks a lesson complete, or undoes that (`completed` is "false"). It's
 * refused unless the form's `readerId`, the reader it was rendered for, is
 * still the one signed in.
 */
export async function setLessonCompleted(
  _prev: CompletionState,
  formData: FormData,
): Promise<CompletionState> {
  const lesson = getLessonById(String(formData.get("lessonId")));
  // Removed, or sent by a page from before lessons were sent by id.
  if (!lesson) {
    return { error: "Couldn't find this lesson. Refresh the page." };
  }
  const completed = formData.get("completed") === "true";

  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect(authHref("/login", lessonHref(lesson)));
  // Someone else signed in after the page loaded.
  if (userId !== formData.get("readerId")) return { error: OTHER_READER_ERROR };

  const { error } = await callSetLessonCompleted({
    p_user_id: userId,
    p_lesson_id: lesson.id,
    p_completed: completed,
  });
  if (error) {
    console.error("Couldn't save lesson progress:", error.message);
    return { error: "Couldn't save your progress. Try again in a moment." };
  }
  if (completed) await awardBadges(supabase, userId);

  // Progress isn't cached on the server, so rerendering the page's dynamic
  // parts is enough to show the change.
  refresh();
  return {};
}
