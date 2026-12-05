import { describe, expect, it } from "vitest";
import { authHref, safeRedirectPath } from "./redirect";

describe("safeRedirectPath", () => {
  it.each([
    ["/", "/"],
    ["/learn/foundations", "/learn/foundations"],
    ["/learn/x?tab=py#quiz", "/learn/x?tab=py#quiz"],
    ["/a/../b", "/b"],
  ])("keeps the same-origin path %s", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });

  it.each([
    null,
    undefined,
    "",
    "learn",
    "https://evil.com",
    "//evil.com",
    "///evil.com",
    "/\\evil.com",
    "\\\\evil.com",
    "/\t/evil.com",
    "/\n/evil.com",
    "javascript:alert(1)",
    "/%5Cevil.com\\",
  ])("falls back to the dashboard for %j", (input) => {
    expect(safeRedirectPath(input)).toBe("/dashboard");
  });
});

describe("authHref", () => {
  it("adds the page to come back to", () => {
    expect(authHref("/login", "/learn/foundations")).toBe(
      "/login?next=%2Flearn%2Ffoundations",
    );
  });

  it("omits next for the home page, the dashboard, and auth pages", () => {
    expect(authHref("/login", "/")).toBe("/login");
    expect(authHref("/login", "/dashboard")).toBe("/login");
    expect(authHref("/signup", "/login")).toBe("/signup");
    expect(authHref("/login", "//evil.com")).toBe("/login");
  });
});
