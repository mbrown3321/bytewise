import { beforeEach, expect, it, vi } from "vitest";

let userId: string | undefined;
const { update, eq } = vi.hoisted(() => {
  const eq = vi.fn(async () => ({ error: null }));
  return { eq, update: vi.fn(() => ({ eq })) };
});
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: userId } } }) },
    from: () => ({ update }),
  }),
}));

const { savePreferredLanguage } = await import("./actions");

beforeEach(() => vi.clearAllMocks());

it("saves a language choice made on the signed-in reader's page", async () => {
  userId = "a";
  await expect(savePreferredLanguage("javascript", "a")).resolves.toEqual({
    saved: true,
  });
  expect(update).toHaveBeenCalledWith({ preferred_language: "javascript" });
  expect(eq).toHaveBeenCalledWith("id", "a");
});

it.each([
  ["another reader's page", "b", "a"],
  ["a signed-out reader", undefined, "a"],
  ["a page that didn't say whose it was", "a", undefined as unknown as string],
])("saves nothing from %s", async (_name, signedIn, readerId) => {
  userId = signedIn;
  await expect(savePreferredLanguage("javascript", readerId)).resolves.toEqual({
    saved: false,
  });
  expect(update).not.toHaveBeenCalled();
});
