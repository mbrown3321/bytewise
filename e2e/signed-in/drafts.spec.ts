import type { Page } from "@playwright/test";
import { openLesson, writeExercise } from "../lesson";
import { expect, logIn, logOut, type Reader, test } from "./reader";

const DRAFT = "// written before logging in";
const SAVED = "// saved to the account";

const editor = (page: Page) =>
  page.getByRole("textbox", { name: "JavaScript code" }).last();

/** Checks the exercise, and waits until the attempt with `code` is saved. */
async function checkAndSave(page: Page, code: string) {
  const saved = page.waitForResponse(
    // Choosing a language is saved with a POST too.
    (response) => response.request().postData()?.includes(code) ?? false,
  );
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await saved;
}

/** Saves code, then logs out, writes a draft, and logs back in. */
async function draftOverSaved(page: Page, reader: Reader) {
  await openLesson(page);
  await writeExercise(page, SAVED);
  await checkAndSave(page, SAVED);
  await logOut(page);
  await openLesson(page);
  await writeExercise(page, DRAFT);
  await logIn(page, reader);
  await openLesson(page);
}

/** Opens the lesson and waits until any draft would have been restored. */
async function expectNoDraft(page: Page) {
  await openLesson(page);
  await expect(editor(page)).toBeVisible();
  // A draft is shown as soon as the page has read the session.
  await page.waitForTimeout(500);
  await expect(editor(page)).not.toContainText(DRAFT);
}

test("a signed-out draft survives a reload and logging in, but not logging out", async ({
  page,
  reader,
  createReader,
}) => {
  await logOut(page);
  await openLesson(page);
  await writeExercise(page, DRAFT);
  await page.reload();
  await expect(editor(page)).toContainText(DRAFT);

  await test.step("a new tab doesn't show it", async () => {
    const other = await page.context().newPage();
    await expectNoDraft(other);
    await other.close();
  });

  await logIn(page, reader);
  await openLesson(page);
  await expect(editor(page)).toContainText(DRAFT);

  await logOut(page);
  await expectNoDraft(page);
  await logIn(page, await createReader());
  await expectNoDraft(page);
});

test("logging out in another tab deletes the draft here", async ({
  page,
  reader,
  createReader,
}) => {
  await logOut(page);
  await openLesson(page);
  await writeExercise(page, DRAFT);
  await logIn(page, reader);

  const other = await page.context().newPage();
  await other.goto("/");
  await logOut(other);
  await logIn(other, await createReader());
  await expectNoDraft(page);
});

test("a draft is shown over saved code, and a Check saves it", async ({
  page,
  reader,
}) => {
  await draftOverSaved(page, reader);
  const useSaved = page.getByRole("button", { name: "Use saved code instead" });
  await expect(useSaved).toBeVisible();
  await expect(editor(page)).toContainText(DRAFT);

  await checkAndSave(page, DRAFT);
  await expect(useSaved).toBeHidden();
  await openLesson(page);
  await expect(editor(page)).toContainText(DRAFT);
  await expect(useSaved).toBeHidden();
});

test("the saved code can replace the draft", async ({ page, reader }) => {
  await draftOverSaved(page, reader);
  await page.getByRole("button", { name: "Use saved code instead" }).click();
  await expect(editor(page)).toContainText(SAVED);
  await page.reload();
  await expect(editor(page)).toContainText(SAVED);
  await expect(editor(page)).not.toContainText(DRAFT);
});
