import { expect, test } from "@playwright/test";
import curriculum from "../content/curriculum.json";
import nextConfig from "../next.config";
import { lessonHref, moduleHref } from "../src/lib/content/urls";

// Modules that moved to another track (MAT-240) keep their old URLs working.
// Each redirect is checked for its module page and the module's first lesson,
// and must land on the page the curriculum has now.
test("moved modules redirect to their new track", async ({ page }) => {
  const redirects = await nextConfig.redirects!();
  expect(redirects.length).toBeGreaterThan(0);

  for (const { source, destination } of redirects) {
    const [trackSlug, moduleSlug] = destination.split("/").slice(2, 4);
    const mod = curriculum.tracks
      .find((t) => t.slug === trackSlug)
      ?.modules.find((m) => m.slug === moduleSlug);
    expect(mod, `${destination} is in the curriculum`).toBeDefined();

    const from = source.replace("/:path*", "");
    const lesson = mod!.lessons[0];
    for (const [oldUrl, newUrl] of [
      [from, moduleHref({ trackSlug, slug: moduleSlug })],
      [
        `${from}/${lesson.slug}`,
        lessonHref({ trackSlug, moduleSlug, ...lesson }),
      ],
    ]) {
      await test.step(`${oldUrl} redirects to ${newUrl}`, async () => {
        await page.goto(oldUrl);
        await expect(page).toHaveURL(newUrl);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      });
    }
  }
});
