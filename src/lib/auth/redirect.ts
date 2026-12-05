// Where users land after signing in when there's no page to go back to.
const FALLBACK = "/dashboard";
const DUMMY_ORIGIN = "http://bytewise.invalid";

// Returns `next` if it's a same-origin path, else the dashboard. Only paths that start
// with a single "/" are allowed, so "//evil.com", "/\evil.com", and absolute
// URLs can't send the user to another site after they sign in.
export function safeRedirectPath(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/")) return FALLBACK;
  // Browsers treat "\" like "/" and strip tabs and newlines from URLs.
  if (/^\/[/\\]/.test(next) || /[\\\u0000-\u001f\u007f]/.test(next)) {
    return FALLBACK;
  }
  // Resolve against a dummy origin as a final check on what browsers would do.
  const url = new URL(next, DUMMY_ORIGIN);
  if (url.origin !== DUMMY_ORIGIN) return FALLBACK;
  return url.pathname + url.search + url.hash;
}

// Pages not worth coming back to after signing in. From the home page,
// landing on the dashboard beats going back.
const SKIP_NEXT = new Set([
  "/",
  FALLBACK,
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth/link-expired",
]);

// A link to an auth page that brings the user back to `from` afterwards.
export function authHref(page: "/login" | "/signup", from: string): string {
  const next = safeRedirectPath(from);
  if (SKIP_NEXT.has(new URL(next, DUMMY_ORIGIN).pathname)) return page;
  return `${page}?${new URLSearchParams({ next })}`;
}

// Where to send the user after they follow a link in an auth email. Supabase
// puts the sign-up's redirect URL (an absolute URL on this site) in `next`,
// so accept that as well as a bare path. `host` is the request's Host
// header. Anything else falls back to the dashboard.
export function confirmRedirectPath(
  next: unknown,
  host: string | null,
): string {
  if (typeof next === "string" && URL.canParse(next)) {
    const url = new URL(next);
    if (!/^https?:$/.test(url.protocol) || url.host !== host) return FALLBACK;
    next = url.pathname + url.search + url.hash;
  }
  return safeRedirectPath(next);
}
