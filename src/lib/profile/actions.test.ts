import { beforeEach, describe, expect, it, vi } from "vitest";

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

const { savePreferredLanguage, updateProfile } = await import("./actions");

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

describe("updateProfile", () => {
  const values = {
    username: "ada",
    display_name: "Ada",
    preferred_language: "python",
    timezone: "UTC",
    leaderboard_opt_in: "on",
  };
  const form = (readerId?: string) => {
    const data = new FormData();
    for (const [name, value] of Object.entries(values)) data.set(name, value);
    if (readerId) data.set("readerId", readerId);
    return data;
  };

  it("saves the signed-in reader's form", async () => {
    userId = "a";
    await expect(updateProfile({}, form("a"))).resolves.toEqual({
      values,
      saved: true,
    });
    expect(update).toHaveBeenCalledWith({
      ...values,
      leaderboard_opt_in: true,
    });
    expect(eq).toHaveBeenCalledWith("id", "a");
  });

  const refused = "Not saved: refresh the page to continue.";
  it.each([
    ["another reader's form", "b", "a", refused],
    ["a form that didn't say whose it was", "b", undefined, refused],
    [
      "a signed-out reader",
      undefined,
      "a",
      "Your session expired. Log in again.",
    ],
  ])("saves nothing from %s", async (_name, signedIn, readerId, error) => {
    userId = signedIn;
    // What was typed comes back, so it stays on the page.
    await expect(updateProfile({}, form(readerId))).resolves.toEqual({
      values,
      error,
    });
    expect(update).not.toHaveBeenCalled();
  });
});
