import { describe, expect, it } from "vitest";
import {
  isTimezone,
  profileSchema,
  toFormValues,
  usernameSchema,
} from "./validation";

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
        timezone: "",
        leaderboard_opt_in: "",
      }),
    ).toEqual({
      username: "abc",
      display_name: null,
      preferred_language: null,
      timezone: null,
      leaderboard_opt_in: false,
    });
  });

  it("trims the display name and keeps the language", () => {
    expect(
      profileSchema.parse({
        username: "abc",
        display_name: " Ada ",
        preferred_language: "javascript",
        timezone: "America/Chicago",
        leaderboard_opt_in: "on",
      }),
    ).toEqual({
      username: "abc",
      display_name: "Ada",
      preferred_language: "javascript",
      timezone: "America/Chicago",
      leaderboard_opt_in: true,
    });
  });

  it("rejects a long display name and an unknown language or timezone", () => {
    const result = profileSchema.safeParse({
      username: "abc",
      display_name: "x".repeat(51),
      preferred_language: "ruby",
      timezone: "Mars/Base",
      leaderboard_opt_in: "",
    });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      "Use at most 50 characters.",
      "Choose a language.",
      "Choose a timezone.",
    ]);
  });

  it("rejects a leaderboard_opt_in a checkbox can't send", () => {
    expect(
      profileSchema.safeParse({
        username: "abc",
        display_name: "",
        preferred_language: "",
        timezone: "",
        leaderboard_opt_in: "true",
      }).success,
    ).toBe(false);
  });
});

it.each([
  ["America/Chicago", true],
  ["UTC", true],
  ["Mars/Base", false],
  ["+05:30", false],
  ["", false],
  [undefined, false],
])("isTimezone(%s) is %s", (name, valid) => {
  expect(isTimezone(name)).toBe(valid);
});

it.each([
  [true, "on"],
  [false, ""],
])("toFormValues shows leaderboard_opt_in %s as %j", (optIn, checkbox) => {
  expect(
    toFormValues({
      username: "abc",
      display_name: null,
      preferred_language: null,
      timezone: null,
      leaderboard_opt_in: optIn,
    }).leaderboard_opt_in,
  ).toBe(checkbox);
});
