import { expect, test as setup } from "@playwright/test";
import { admin } from "./reader";

// The local stack only starts auth and REST when they get a request. If the
// first REST requests are every worker's first login at once, they can take
// over 10 seconds, with the login page waiting on "Logging in…". So wake both
// with one request each first.
setup("wake the local Supabase stack", async () => {
  const supabase = admin();
  const [users, profiles] = await Promise.all([
    supabase.auth.admin.listUsers({ perPage: 1 }),
    supabase.from("profiles").select("id").limit(1),
  ]);
  expect(users.error).toBeNull();
  expect(profiles.error).toBeNull();
});
