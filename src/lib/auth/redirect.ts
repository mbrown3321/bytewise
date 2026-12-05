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

// A link to an auth page that brings the user back to `from` afterwards.
export function authHref(page: "/login" | "/signup", from: string): string {
  const next = safeRedirectPath(from);
  // From the home page, landing on the dashboard beats going back.
  if (["/", FALLBACK, "/login", "/signup"].includes(next)) return page;
  return `${page}?${new URLSearchParams({ next })}`;
}
