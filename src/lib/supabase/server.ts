import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "./database.types";
import { getSupabaseEnv } from "./env";

// Supabase client for Server Components, Server Actions, and Route Handlers.
// Create a new client per request; never share one across requests.
export async function createClient() {
  const cookieStore = await cookies();

  const { url, publishableKey } = getSupabaseEnv();
  return createServerClient<Database>(
    url,
    publishableKey,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server Components can't set cookies. The proxy refreshes the
            // session instead, so this is safe to ignore.
          }
        },
      },
    },
  );
}
