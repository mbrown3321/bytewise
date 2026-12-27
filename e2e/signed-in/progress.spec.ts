import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { readLessonItems } from "../../src/lib/content/lesson-plugins";
import { readLessonSource } from "../../src/lib/content/loader";
import { lesson, openLesson, writeExercise } from "../lesson";
import { expect, test } from "./reader";

// The answers and the exercise come from the lesson itself.
const { exercises, questions } = readLessonItems(
  readLessonSource(lesson),
  lesson.file,
);
const [exerciseId] = exercises.keys();
const answers = [...questions.values()].map((question) => question.correct);

const XP = { question: 10, exercise: 20, lesson: 50 };

/** The lesson's nth quiz question. */
const question = (page: Page, index: number) =>
  page
    .locator("form")
    .filter({ has: page.getByRole("radio").or(page.getByRole("checkbox")) })
    .nth(index);

async function answerCorrectly(page: Page, index: number) {
  const form = question(page, index);
  for (const option of answers[index])
    await form
      .getByRole("radio")
      .or(form.getByRole("checkbox"))
      .nth(option)
      .check();
  await form.getByRole("button", { name: "Check answer" }).click();
  await expect(form.getByText("Correct!")).toBeVisible();
}

const header = (page: Page) => page.getByRole("banner");
const status = (page: Page, text: string) =>
  page.getByRole("status").filter({ hasText: text });

test.beforeEach(async ({ page }) => {
  await openLesson(page);
  await expect(header(page).getByText("0 XP", { exact: true })).toBeVisible();
});

test("a correct quiz answer earns XP, starts a streak and is restored", async ({
  page,
}) => {
  await expect(header(page).getByTitle(/streak/)).toHaveCount(0);

  await answerCorrectly(page, 0);
  await expect(status(page, `+${XP.question} XP`)).toBeVisible();
  await expect(
    header(page).getByText(`${XP.question} XP`, { exact: true }),
  ).toBeVisible();
  await expect(header(page).getByTitle("1-day streak")).toBeVisible();

  await openLesson(page);
  await expect(question(page, 0).getByText("Correct!")).toBeVisible();
  await expect(question(page, 1).getByText("Correct!")).toBeHidden();
});

test("passing the exercise and the quiz completes the lesson", async ({
  page,
}) => {
  const total = XP.exercise + answers.length * XP.question + XP.lesson;
  const solution = readFileSync(`solutions/${exerciseId}.js`, "utf8").trim();

  await test.step("pass the exercise", async () => {
    const exercise = await writeExercise(page, solution);
    await exercise.getByRole("button", { name: "Check" }).click();
    await expect(exercise.getByText("All tests passed!")).toBeVisible();
    await expect(status(page, `+${XP.exercise} XP`)).toBeVisible();
    await expect(status(page, "Badge unlocked")).toContainText("Hello World");
  });

  await test.step("the attempt is restored when the lesson is reopened", async () => {
    await openLesson(page);
    await expect(
      page.getByRole("textbox", { name: "JavaScript code" }).last(),
    ).toContainText(solution.split("\n")[0]);
    await expect(
      page.getByRole("button", { name: "Mark complete" }),
    ).toBeVisible();
  });

  await test.step("answer every question", async () => {
    for (const index of answers.keys()) await answerCorrectly(page, index);
    await expect(
      page.getByRole("button", { name: "Mark as not complete" }),
    ).toBeVisible();
    await expect(status(page, "Badge unlocked")).toContainText("First Steps");
    await expect(
      header(page).getByText(`${total} XP`, { exact: true }),
    ).toBeVisible();
  });

  const onDashboard = page
    .getByRole("region", { name: "Recent activity" })
    .getByRole("listitem")
    .filter({ hasText: lesson.title });
  await test.step("the dashboard shows it completed", async () => {
    await page.goto("/dashboard");
    await expect(onDashboard).toContainText("Completed");
  });

  await test.step("marking it not complete keeps the XP", async () => {
    await openLesson(page);
    await page.getByRole("button", { name: "Mark as not complete" }).click();
    await expect(
      page.getByRole("button", { name: "Mark complete" }),
    ).toBeVisible();
    await page.goto("/dashboard");
    await expect(onDashboard).toContainText("In progress");
    await expect(
      header(page).getByText(`${total} XP`, { exact: true }),
    ).toBeVisible();
  });
});
