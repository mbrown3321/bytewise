import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "./route";

const signOut = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signOut } }),
}));
beforeEach(() => signOut.mockReset().mockResolvedValue({ error: null }));

const post = (site: string) =>
  POST(
    new NextRequest("https://bytewise.dev/auth/logout", {
      method: "POST",
      headers: { "sec-fetch-site": site },
    }),
  );

it("signs out and goes home", async () => {
  const response = await post("same-origin");
  expect(signOut).toHaveBeenCalledOnce();
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe("/");
});

it("still signs out this browser when Supabase can't be reached", async () => {
  signOut.mockResolvedValueOnce({ error: new Error("down") });
  expect((await post("same-origin")).status).toBe(303);
  expect(signOut).toHaveBeenLastCalledWith({ scope: "local" });
});

it.each(["cross-site", "same-site"])("refuses %s posts", async (site) => {
  expect((await post(site)).status).toBe(403);
  expect(signOut).not.toHaveBeenCalled();
});
