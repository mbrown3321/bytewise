import { redirect } from "next/navigation";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/server";
import { GET } from "./route";

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect ${url}`);
  }),
}));

const verifyOtp = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ auth: { verifyOtp } })),
}));

beforeEach(() => {
  vi.mocked(redirect).mockClear();
  vi.mocked(createClient).mockClear();
  verifyOtp.mockReset().mockResolvedValue({ error: null });
});

function visit(query: string) {
  return GET(
    new NextRequest(`https://bytewise.dev/auth/confirm?${query}`, {
      headers: { host: "bytewise.dev" },
    }),
  );
}

describe("GET /auth/confirm", () => {
  it("verifies the token and goes to next", async () => {
    await expect(
      visit(
        "token_hash=abc&type=email&next=" +
          encodeURIComponent("https://bytewise.dev/learn/x"),
      ),
    ).rejects.toThrow("redirect /learn/x");
    expect(verifyOtp).toHaveBeenCalledWith({
      type: "email",
      token_hash: "abc",
    });
  });

  it("ignores a next on another site", async () => {
    await expect(
      visit("token_hash=abc&type=email&next=https://evil.com/"),
    ).rejects.toThrow("redirect /dashboard");
    expect(redirect).toHaveBeenLastCalledWith("/dashboard");
  });

  it("sends a password reset to the new password page", async () => {
    await expect(
      visit("token_hash=abc&type=recovery&next=/learn"),
    ).rejects.toThrow("redirect /reset-password");
  });

  it("explains an expired or used link", async () => {
    verifyOtp.mockResolvedValue({ error: { code: "otp_expired" } });
    await expect(visit("token_hash=abc&type=email")).rejects.toThrow(
      "redirect /auth/link-expired",
    );
  });

  it.each(["type=email", "token_hash=abc", "token_hash=abc&type=sms"])(
    "rejects %s without calling Supabase",
    async (query) => {
      await expect(visit(query)).rejects.toThrow("redirect /auth/link-expired");
      expect(createClient).not.toHaveBeenCalled();
    },
  );
});
