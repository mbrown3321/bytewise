import { expect, type Page } from "@playwright/test";
import curriculum from "../content/curriculum.json";
import { lessonHref } from "../src/lib/content/urls";

// The lesson most specs run against. Its URL, titles and neighbours come from
// the curriculum, so renaming it doesn't break the tests. The code-tab and
// quiz specs also rely on its prose: the first example prints 4, and the quiz
// starts with the "first-step" question.
const TRACK = "foundations";
const MODULE = "debugging";
const LESSON = "a-debugging-process";

const track = curriculum.tracks.find((t) => t.slug === TRACK)!;
const mod = track.modules.find((m) => m.slug === MODULE)!;
const lessons = track.modules.flatMap((m) =>
  m.lessons.map((lesson) => ({ ...lesson, moduleSlug: m.slug })),
);
const index = lessons.findIndex(
  (l) => l.moduleSlug === MODULE && l.slug === LESSON,
);

const href = (lesson: (typeof lessons)[number]) =>
  lessonHref({ trackSlug: TRACK, ...lesson });

export const lesson = {
  file: lessons[index].file,
  href: href(lessons[index]),
  title: lessons[index].title,
  breadcrumbs: ["Tracks", track.title, mod.title],
  previous: { href: href(lessons[index - 1]), title: lessons[index - 1].title },
};

/**
 * Opens the lesson and waits for it to hydrate. Its tabs, quiz options and
 * buttons are prerendered, so a click before hydration does nothing (or
 * submits a quiz form as a plain GET). Code editors only render once
 * hydrated, so the first one is the signal.
 */
export async function openLesson(page: Page) {
  await page.goto(lesson.href);
  await expect(
    page.getByRole("group", { name: /editor$/ }).first(),
  ).toBeVisible();
}

/**
 * Replaces the code in the lesson's exercise, in JavaScript. Returns the
 * exercise, ready to run or check.
 */
export async function writeExercise(page: Page, code: string) {
  // The lesson ends with one exercise.
  const exercise = page.getByRole("region", { name: /^Exercise / });
  await exercise
    .getByRole("group", { name: "Exercise language" })
    .getByRole("button", { name: "JavaScript" })
    .click();
  await exercise.getByRole("textbox", { name: "JavaScript code" }).click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(code);
  return exercise;
}

/** The lesson's nth quiz question. */
export const question = (page: Page, index: number) =>
  page
    .locator("form")
    .filter({ has: page.getByRole("radio").or(page.getByRole("checkbox")) })
    .nth(index);
