import { expect, test } from "@playwright/test";
import { lesson } from "./lesson";

// The form arrives complete, so it works before the page's scripts load.
// Swapping one copy of the form for another as the page loads would wipe what
// a fast reader or a password manager had already filled in.
for (const path of ["/login", "/signup", "/forgot-password", "/reset-password"])
  test(`${path} is sent with a single form that knows the next page`, async ({
    request,
  }) => {
    const html = await (await request.get(`${path}?next=/learn`)).text();
    expect(html.match(/<form\b/g)).toHaveLength(1);
    expect(html).toContain('<input type="hidden" name="next" value="/learn"/>');
  });

test("the auth pages remember the page the reader came from", async ({
  page,
}) => {
  await page.goto(lesson.href);
  const query = new URLSearchParams({ next: lesson.href });
  // The header shows a plain link to /login until the session is known.
  const signIn = page
    .getByRole("banner")
    .getByRole("link", { name: "Sign in" });
  await expect(signIn).toHaveAttribute("href", `/login?${query}`);
  await signIn.click();
  await expect(page).toHaveURL(`/login?${query}`);

  // Both by following links and after a full page load.
  const signUp = page.getByRole("link", { name: "Create an account" });
  await expect(signUp).toHaveAttribute("href", `/signup?${query}`);
  await page.reload();
  await expect(signUp).toHaveAttribute("href", `/signup?${query}`);
  await signUp.click();
  await expect(
    page.getByRole("main").getByRole("link", { name: "Log in" }),
  ).toHaveAttribute("href", `/login?${query}`);

  // Going to plain /login forgets it.
  await page.goto(`/login?${query}`);
  await expect(signUp).toHaveAttribute("href", `/signup?${query}`);
  await expect(signIn).toHaveAttribute("href", "/login");
  await signIn.click();
  await expect(page).toHaveURL("/login");
  await expect(signUp).toHaveAttribute("href", "/signup");
});
