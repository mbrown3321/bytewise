import type { Page } from "@playwright/test";
import { openLesson } from "../lesson";
import { expect, logIn, test } from "./reader";

/** Comes back to a page. Playwright's pages never lose focus on their own. */
const focus = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event("focus")));

const profile = (page: Page) =>
  page.getByRole("banner").getByTitle("Your profile");

test("a page reloads when someone else has logged in from another tab", async ({
  page,
  createReader,
}) => {
  await openLesson(page);
  const editor = page.getByRole("textbox", { name: "Python code" }).last();
  const draft = "# the first reader's draft";
  await editor.click();
  await page.keyboard.insertText(draft);
  await expect(editor).toContainText(draft);
  const firstName = await profile(page).innerText();

  const other = await page.context().newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Log out" }).click();
  await expect(other.getByRole("link", { name: "Sign in" })).toBeVisible();
  // Signed out isn't someone else, so the draft stays.
  await focus(page);
  await expect(editor).toContainText(draft);

  await logIn(other, await createReader());
  const secondName = await profile(other).innerText();
  expect(secondName).not.toBe(firstName);

  await focus(page);
  await expect(profile(page)).toHaveText(secondName);
  await expect(editor).toBeVisible();
  await expect(editor).not.toContainText(draft);
});
