import { describe, expect, it } from "vitest";
import { profileSchema, usernameSchema } from "./validation";

describe("usernameSchema", () => {
  it.each(["abc", "matthew-4821", "a1-b2-c3", "x".repeat(30)])(
    "accepts %s",
    (username) => expect(usernameSchema.parse(username)).toBe(username),
  );

  it("trims and lowercases", () => {
    expect(usernameSchema.parse("  Matthew ")).toBe("matthew");
  });

  it.each([
    ["ab", /at least 3/],
    ["x".repeat(31), /at most 30/],
    ["-abc", /hyphens/],
    ["abc-", /hyphens/],
    ["ab--c", /hyphens/],
    ["a_bc", /hyphens/],
    ["a bc", /hyphens/],
  ])("rejects %s", (username, message) => {
    const result = usernameSchema.safeParse(username);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toMatch(message);
  });
});

describe("profileSchema", () => {
  it("turns blanks into null", () => {
    expect(
      profileSchema.parse({
        username: "abc",
        display_name: "   ",
        preferred_language: "",
      }),
    ).toEqual({ username: "abc", display_name: null, preferred_language: null });
  });

  it("trims the display name and keeps the language", () => {
    expect(
      profileSchema.parse({
        username: "abc",
        display_name: " Ada ",
        preferred_language: "javascript",
      }),
    ).toEqual({
      username: "abc",
      display_name: "Ada",
      preferred_language: "javascript",
    });
  });

  it("rejects a long display name and an unknown language", () => {
    const result = profileSchema.safeParse({
      username: "abc",
      display_name: "x".repeat(51),
      preferred_language: "ruby",
    });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      "Use at most 50 characters.",
      "Choose a language.",
    ]);
  });
});
