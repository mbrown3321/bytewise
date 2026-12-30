import { randomUUID } from "node:crypto";
import { test as base, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { localSupabase } from "../supabase";

export type Reader = { email: string; password: string };

type Fixtures = {
  /** Creates a reader with no history. They're deleted after the test. */
  createReader: () => Promise<Reader>;
  /** A new reader, signed in on `page` before every test. */
  reader: Reader;
};

/** The local stack's admin client, for what readers can't do themselves. */
export function admin() {
  const supabase = localSupabase();
  if (!supabase)
    throw new Error(
      "Signed-in tests need the local Supabase stack. Start it with `npm run supabase -- start`, or run only the signed-out tests with `npm run test:e2e -- --project chromium`.",
    );
  return createClient(supabase.url, supabase.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** The link in a password reset email, without sending one. */
export async function resetLink({ email }: Reader) {
  const { data, error } = await admin().auth.admin.generateLink({
    type: "recovery",
    email,
  });
  if (error) throw error;
  const query = new URLSearchParams({
    token_hash: data.properties.hashed_token,
    type: "recovery",
  });
  return `/auth/confirm?${query}`;
}

/**
 * Tests that need a signed-in reader. Each gets its own, because XP and badges
 * are earned once per reader.
 */
export const test = base.extend<Fixtures>({
  createReader: async ({}, provide) => {
    const { auth } = admin();
    const ids: string[] = [];

    await provide(async () => {
      const reader = {
        email: `e2e-${randomUUID()}@example.com`,
        password: randomUUID(),
      };
      const { data, error } = await auth.admin.createUser({
        ...reader,
        email_confirm: true,
      });
      if (error) throw error;
      ids.push(data.user.id);
      return reader;
    });

    for (const id of ids) {
      const { error } = await auth.admin.deleteUser(id);
      if (error) throw error;
    }
  },

  reader: [
    async ({ page, createReader }, provide) => {
      const reader = await createReader();
      await logIn(page, reader);
      await provide(reader);
    },
    { auto: true },
  ],
});

export { expect };

/** Logs in through the login page. */
export async function logIn(page: Page, reader: Reader) {
  await page.goto("/login");
  await fillLogIn(page, reader);
}

/** Logs in from the login page that's already open. */
export async function fillLogIn(page: Page, { email, password }: Reader) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
}

export async function logOut(page: Page) {
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
}

/**
 * Returns a function giving the replies so far to server actions on `path`.
 * They're read on the way through, since a reload discards the response. All
 * are kept, since the reloaded page can send actions of its own.
 */
export async function readReplies(page: Page, path: string) {
  let replies = "";
  await page.route(path, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const response = await route.fetch();
    replies += await response.text();
    await route.fulfill({ response });
  });
  return () => replies;
}
