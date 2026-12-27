import { expect, test, type Locator } from "@playwright/test";
import { openLesson } from "./lesson";

/** Whether a log is scrolled to its last line. */
const atBottom = (log: Locator) =>
  log.evaluate(
    (element) =>
      element.scrollHeight - element.scrollTop - element.clientHeight < 8,
  );

test("an exercise's console shows the end of output printed while it was hidden", async ({
  page,
}) => {
  await openLesson(page);
  // The lesson ends with one exercise.
  const exercise = page.getByRole("region", { name: /^Exercise / });
  await exercise
    .getByRole("group", { name: "Exercise language" })
    .getByRole("button", { name: "JavaScript" })
    .click();

  const editor = exercise.getByRole("textbox", { name: "JavaScript code" });
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(
    "for (let i = 1; i <= 100; i++) {\n" +
      "  console.log(i);\n" +
      "  await new Promise((resolve) => setTimeout(resolve, 10));\n" +
      "}",
  );
  await exercise.getByRole("button", { name: "Run" }).click();
  // Only JavaScript has run, so this is its console, shown or not.
  const log = exercise.getByRole("log", { includeHidden: true });
  await expect(log).toContainText("1");

  // The exercise's picker waits for the Run, but the lesson's code tabs
  // switch every block's language, hiding the JavaScript console mid-Run.
  const tabs = page.getByRole("tablist", { name: "Code language" }).first();
  await tabs.getByRole("tab", { name: "Python" }).click();
  await expect(
    exercise.getByRole("textbox", { name: "Python code" }),
  ).toBeVisible();
  await expect(log).toBeHidden();
  await expect(log).toContainText("100");
  await tabs.getByRole("tab", { name: "JavaScript" }).click();
  await expect(log).toBeVisible();
  await expect.poll(() => atBottom(log)).toBe(true);
});
