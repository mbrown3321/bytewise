import { describe, expect, it } from "vitest";
import { logInSchema, parseCredentials, signUpSchema } from "./validation";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("parseCredentials", () => {
  it("trims the email", () => {
    expect(
      parseCredentials(
        logInSchema,
        form({ email: "  ada@example.com ", password: "x" }),
      ),
    ).toEqual({
      success: true,
      data: { email: "ada@example.com", password: "x" },
    });
  });

  it("reports missing fields", () => {
    expect(parseCredentials(logInSchema, form({}))).toEqual({
      success: false,
      fieldErrors: {
        email: "Enter your email.",
        password: "Enter your password.",
      },
    });
  });

  it("rejects an invalid email", () => {
    const result = parseCredentials(
      logInSchema,
      form({ email: "ada", password: "x" }),
    );
    expect(result).toEqual({
      success: false,
      fieldErrors: { email: "Enter a valid email address." },
    });
  });

  it("requires a long enough password to sign up", () => {
    const fields = { email: "ada@example.com", password: "short" };
    expect(parseCredentials(logInSchema, form(fields)).success).toBe(true);
    expect(parseCredentials(signUpSchema, form(fields))).toEqual({
      success: false,
      fieldErrors: { password: "Use at least 8 characters." },
    });
  });

  it("caps the password length to sign up", () => {
    const result = parseCredentials(
      signUpSchema,
      // 25 characters, but 75 bytes in UTF-8.
      form({ email: "ada@example.com", password: "€".repeat(25) }),
    );
    expect(result).toEqual({
      success: false,
      fieldErrors: { password: "That password is too long." },
    });
  });
});
