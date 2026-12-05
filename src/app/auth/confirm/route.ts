import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { confirmRedirectPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/server";

const OTP_TYPES = [
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
] as const satisfies readonly EmailOtpType[];

function isOtpType(type: string | null): type is EmailOtpType {
  return (OTP_TYPES as readonly (string | null)[]).includes(type);
}

// The links in auth emails (supabase/templates/) land here. Verifying the
// token signs the user in; then they go on to `next`, or to set a new
// password after a reset.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type");

  let verified = false;
  if (tokenHash && isOtpType(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    verified = !error;
  }

  if (!verified) redirect("/auth/link-expired");
  if (type === "recovery") redirect("/reset-password");
  redirect(
    confirmRedirectPath(params.get("next"), request.headers.get("host")),
  );
}
