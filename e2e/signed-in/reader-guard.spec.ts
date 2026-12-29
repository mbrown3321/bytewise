import type { Page } from "@playwright/test";
import { lesson, openLesson, question } from "../lesson";
import { expect, fillLogIn, logIn, logOut, test } from "./reader";

/** Comes back to a page. Playwright's pages never lose focus on their own. */
const focus = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event("focus")));

const profile = (page: Page) =>
  page.getByRole("banner").getByTitle("Your profile");

/** Logs the reader out from a new tab, and returns that tab. */
async function logOutElsewhere(page: Page) {
  const other = await page.context().newPage();
  await other.goto("/");
  await logOut(other);
  return other;
}

/**
 * Returns a function giving the last reply to a server action on `path`. It's
 * read on the way through, since a reload discards the response.
 */
async function readReply(page: Page, path: string) {
  let reply = "";
  await page.route(path, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const response = await route.fetch();
    reply = await response.text();
    await route.fulfill({ response });
  });
  return () => reply;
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
  const reply = await readReply(page, lesson.href);
  await form.getByRole("radio").first().check();
  await form.getByRole("button", { name: "Check answer" }).click();
  await expect.poll(reply).toContain("Not saved");

  // It reloads as the second reader's page, without the answer.
  await expect(profile(page)).toHaveText(secondName);
  await openLesson(page);
  await expect(
    form.getByRole("button", { name: "Check answer" }),
  ).toBeVisible();
  await expect(form.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("the last reader's settings aren't saved for the next one", async ({
  page,
  createReader,
}) => {
  // Straight from logging in, so the document itself loaded signed out.
  await page.getByRole("link", { name: "Settings" }).click();
  const username = page.getByRole("textbox", { name: "Username" });
  const displayName = page.getByRole("textbox", { name: "Display name" });
  const firstUsername = await username.inputValue();
  const other = await logOutElsewhere(page);
  await logIn(other, await createReader());
  await other.goto("/settings");
  const secondUsername = await other
    .getByRole("textbox", { name: "Username" })
    .inputValue();
  expect(secondUsername).not.toBe(firstUsername);

  // The first page hasn't noticed, so it's up to the server.
  await expect(username).toHaveValue(firstUsername);
  const reply = await readReply(page, "/settings");
  await displayName.fill("The first reader");
  await page.getByRole("button", { name: "Save" }).click();
  await expect.poll(reply).toContain("Not saved");

  // It reloads as the second reader's page, with their settings unchanged.
  await expect(username).toHaveValue(secondUsername);
  await expect(displayName).toHaveValue("");
});

test("the last reader's page can't complete a lesson for the next one", async ({
  page,
  createReader,
}) => {
  await openLesson(page);
  const complete = page.getByRole("button", { name: "Mark complete" });
  await expect(complete).toBeVisible();
  const other = await logOutElsewhere(page);
  await logIn(other, await createReader());
  const secondName = await profile(other).innerText();

  await expect(profile(page)).not.toHaveText(secondName);
  const reply = await readReply(page, lesson.href);
  await complete.click();
  await expect.poll(reply).toContain("Not saved");

  await expect(profile(page)).toHaveText(secondName);
  await expect(complete).toBeVisible();
  await expect(
    page.getByRole("banner").getByText("0 XP", { exact: true }),
  ).toBeVisible();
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

test("Back after Log out doesn't show the last reader's page", async ({
  page,
  reader,
}) => {
  // The document loads signed out, then its reader logs in from a page with
  // no form of theirs, so only the header knows who they are. Following links
  // keeps the same document; page.goto would load one that's signed in.
  await logOut(page);
  await openLesson(page);
  const header = page.getByRole("banner");
  await header.getByRole("link", { name: "Git recipes" }).click();
  await expect(page).toHaveURL("/git");
  await header.getByRole("link", { name: "Sign in" }).click();
  await fillLogIn(page, reader);

  await logOutElsewhere(page);
  await expect(profile(page)).toBeVisible();
  // Playwright turns off the browser's back/forward cache, so stand in for
  // it: the page comes back as it was, with nobody signed in.
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    ),
  );
  await expect(header.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(profile(page)).toBeHidden();
});
