import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// The Log out button's plain form posts here. Unlike a server action, that
// loads a new document, which drops the pages Next keeps in memory with their
// state, so the next person to log in can't see or save this reader's code.
export async function POST(request: NextRequest) {
  // Other sites can't log readers out. Browsers without this header still
  // don't send the SameSite=Lax session cookies with cross-site posts.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") {
    return new NextResponse(null, { status: 403 });
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  // If Supabase can't be reached, at least sign out this browser.
  if (error) await supabase.auth.signOut({ scope: "local" });
  // 303, so the browser follows with a GET.
  return new NextResponse(null, { status: 303, headers: { Location: "/" } });
}
