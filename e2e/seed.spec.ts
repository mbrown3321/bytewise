// The starting point for Playwright's test agents (.claude/agents): the
// planner and generator run this test to set up the page before exploring.
// Readers are signed out here; e2e/signed-in/ has the signed-in tests.
import { test } from "@playwright/test";

test.describe("Seed", () => {
  test("seed", async ({ page }) => {
    await page.goto("/learn");
  });
});
