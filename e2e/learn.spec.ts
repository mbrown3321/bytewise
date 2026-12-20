import { expect, test } from "@playwright/test";
import curriculum from "../content/curriculum.json";
import { LEARN_PATH } from "../src/lib/content/urls";
import { lesson } from "./lesson";

test("the tracks page lists every track", async ({ page }) => {
  await page.goto(LEARN_PATH);

  const tracks = page.getByRole("list", { name: "Tracks" }).getByRole("link");
  await expect(tracks).toHaveCount(curriculum.tracks.length);
  for (const track of curriculum.tracks) {
    await expect(
      page.getByRole("heading", { name: track.title, exact: true }),
    ).toBeVisible();
  }
});

test("a lesson renders with breadcrumbs and links to the previous one", async ({
  page,
}) => {
  await page.goto(lesson.href);

  await expect(
    page.getByRole("heading", { level: 1, name: lesson.title }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link"),
  ).toHaveText(lesson.breadcrumbs);

  await page
    .getByRole("navigation", { name: "Lessons" })
    .getByRole("link", { name: lesson.previous.title })
    .click();
  await expect(page).toHaveURL(lesson.previous.href);
  await expect(
    page.getByRole("heading", { level: 1, name: lesson.previous.title }),
  ).toBeVisible();
});
