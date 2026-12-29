import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, logIn, logOut, readReplies, resetLink, test } from "./reader";

const password = (page: Page) =>
  page.getByRole("textbox", { name: "New password" });
const submit = (page: Page) =>
  page.getByRole("button", { name: "Set password" });

test("a reset link sets a new password", async ({ page, reader }) => {
  const newPassword = randomUUID();
  await page.goto(await resetLink(reader));
  await expect(page.getByText(reader.email)).toBeVisible();
  await password(page).fill(newPassword);
  await submit(page).click();
  await expect(page).toHaveURL("/dashboard");

  await logOut(page);
  await logIn(page, { ...reader, password: newPassword });
});

test("a reset form doesn't set the next reader's password", async ({
  page,
  reader,
  createReader,
}) => {
  await page.goto(await resetLink(reader));
  await password(page).fill(randomUUID());
  // Someone else opens their own link in another tab.
  const second = await createReader();
  const other = await page.context().newPage();
  await other.goto(await resetLink(second));
  await expect(password(other)).toBeVisible();

  // The first tab hasn't noticed, so it's up to the server. It then reloads
  // as the second reader's form, and says so.
  const replies = await readReplies(page, "/reset-password");
  await submit(page).click();
  await expect.poll(replies).toContain("Not saved");
  await expect(page.getByText(second.email)).toBeVisible();

  // Their old password still works.
  await other.goto("/");
  await logOut(other);
  await logIn(other, second);
});
