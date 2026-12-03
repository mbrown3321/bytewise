// Read each var by its literal name so Next.js inlines it into the browser bundle.
// Checked on call, not on import, so only code that creates a client fails.
export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    const missing = [
      !url && "NEXT_PUBLIC_SUPABASE_URL",
      !publishableKey && "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    ].filter(Boolean);
    throw new Error(`Missing ${missing.join(" and ")}. See .env.example.`);
  }

  return { url, publishableKey };
}
