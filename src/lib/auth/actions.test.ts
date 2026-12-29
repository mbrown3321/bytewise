import { beforeEach, describe, expect, it, vi } from "vitest";
import { OTHER_READER_ERROR } from "@/lib/profile/validation";

type Claims = { sub: string; amr: { method: string; timestamp: number }[] };
let claims: Claims | undefined;
const { updateUser, redirect } = vi.hoisted(() => ({
  updateUser: vi.fn(async () => ({ error: null })),
  redirect: vi.fn(),
}));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({ data: claims && { claims } }),
      updateUser,
    },
  }),
}));

const { updatePassword } = await import("./actions");

const now = () => Date.now() / 1000;
const signedIn = (sub: string, method = "otp", timestamp = now()): Claims => ({
  sub,
  amr: [{ method, timestamp }],
});
function submit(readerId?: string) {
  const form = new FormData();
  form.set("password", "a new password");
  if (readerId) form.set("readerId", readerId);
  return updatePassword({}, form);
}

beforeEach(() => vi.clearAllMocks());

describe("updatePassword", () => {
  it("sets the password of the reader the form was rendered for", async () => {
    claims = signedIn("a");
    await submit("a");
    expect(updateUser).toHaveBeenCalledWith({ password: "a new password" });
    expect(redirect).toHaveBeenCalledWith("/dashboard");
  });

  it.each([
    ["for another reader", "a"],
    ["for nobody", undefined],
  ])("refuses a form rendered %s", async (_, readerId) => {
    claims = signedIn("b");
    await expect(submit(readerId)).resolves.toEqual({
      error: OTHER_READER_ERROR,
    });
    expect(updateUser).not.toHaveBeenCalled();
  });

  it.each([
    ["signed out", undefined],
    ["signed in with a password", signedIn("a", "password")],
    ["on an old link", signedIn("a", "otp", now() - 2 * 60 * 60)],
  ])("needs a recent reset link, not %s", async (_, session) => {
    claims = session;
    const { error } = await submit("a");
    expect(error).toMatch("Your reset link has expired");
    expect(updateUser).not.toHaveBeenCalled();
  });
});
