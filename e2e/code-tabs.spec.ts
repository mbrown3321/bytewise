import { expect, test } from "@playwright/test";
import { openLesson } from "./lesson";

test("a JavaScript example runs and prints to its console", async ({
  page,
}) => {
  await openLesson(page);

  // The first example averages [4, 5, 3]. It isn't a type-along block, so it
  // can run straight away.
  await page.getByRole("tab", { name: "JavaScript" }).first().click();
  const example = page.getByRole("tabpanel").first();
  await expect(
    example.getByRole("group", { name: "JavaScript editor" }),
  ).toBeVisible();

  await example.getByRole("button", { name: "Run" }).click();
  await expect(
    example.getByRole("region", { name: "Console" }).getByRole("log"),
  ).toHaveText("4");
});

test("the code language applies to every example and survives a reload", async ({
  page,
}) => {
  await openLesson(page);

  const tablists = page.getByRole("tablist", { name: "Code language" });
  const count = await tablists.count();
  expect(count).toBeGreaterThan(1);
  const selected = (name: string) =>
    page.getByRole("tab", { name, selected: true });

  // Python is the default.
  await expect(selected("Python")).toHaveCount(count);

  // Choosing JavaScript on the first example switches all of them.
  await tablists.first().getByRole("tab", { name: "JavaScript" }).click();
  await expect(selected("JavaScript")).toHaveCount(count);

  await page.reload();
  await expect(selected("JavaScript")).toHaveCount(count);
});
