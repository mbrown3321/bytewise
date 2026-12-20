import { expect, test, type Page } from "@playwright/test";
import { openLesson } from "./lesson";

// The first question of the lesson's quiz (id "first-step").
async function firstStepQuestion(page: Page) {
  await openLesson(page);
  const prompt = page.getByRole("group", {
    name: /What should you do first\?/,
  });
  return page.locator("form").filter({ has: prompt });
}

test("a correct answer is marked correct and explained", async ({ page }) => {
  const question = await firstStepQuestion(page);

  await question
    .getByRole("radio", {
      name: "Find an input that gives the wrong total every time",
    })
    .check();
  await question.getByRole("button", { name: "Check answer" }).click();

  await expect(question.getByText("Correct!")).toBeVisible();
  await expect(question.getByText(/Reproduce it first\./)).toBeVisible();
});

test("a wrong answer can be reset and answered again", async ({ page }) => {
  const question = await firstStepQuestion(page);

  await question
    .getByRole("radio", {
      name: "Start changing the code that calculates the total",
    })
    .check();
  await question.getByRole("button", { name: "Check answer" }).click();
  await expect(question.getByText("Not quite.")).toBeVisible();

  await question.getByRole("button", { name: "Reset" }).click();
  await expect(question.getByText("Not quite.")).toBeHidden();
  await expect(question.getByRole("radio", { checked: true })).toHaveCount(0);
});
