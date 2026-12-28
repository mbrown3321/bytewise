import type { Page } from "@playwright/test";
import { lesson, openLesson, question } from "../lesson";
import { expect, logIn, test } from "./reader";

/** Comes back to a page. Playwright's pages never lose focus on their own. */
const focus = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event("focus")));

const profile = (page: Page) =>
  page.getByRole("banner").getByTitle("Your profile");

/** Logs the reader out from a new tab, and returns that tab. */
async function logOutElsewhere(page: Page) {
  const other = await page.context().newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Log out" }).click();
  await expect(other.getByRole("link", { name: "Sign in" })).toBeVisible();
  return other;
}

test("an answer from the last reader's page isn't saved for the next one", async ({
  page,
  createReader,
}) => {
  await openLesson(page);
  const other = await logOutElsewhere(page);
  await logIn(other, await createReader());
  const secondName = await profile(other).innerText();

  // The first page hasn't noticed, so it's up to the server.
  await expect(profile(page)).not.toHaveText(secondName);
  const form = question(page, 0);
  // Read on the way through: the reload discards the response.
  let reply = "";
  await page.route(lesson.href, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const response = await route.fetch();
    reply = await response.text();
    await route.fulfill({ response });
  });
  await form.getByRole("radio").first().check();
  await form.getByRole("button", { name: "Check answer" }).click();
  await expect.poll(() => reply).toContain("Not saved");

  // It reloads as the second reader's page, without the answer.
  await expect(profile(page)).toHaveText(secondName);
  await openLesson(page);
  await expect(
    form.getByRole("button", { name: "Check answer" }),
  ).toBeVisible();
  await expect(form.getByRole("radio", { checked: true })).toHaveCount(0);
});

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

  const other = await logOutElsewhere(page);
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
