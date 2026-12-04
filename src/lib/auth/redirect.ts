const FALLBACK = "/";
const DUMMY_ORIGIN = "http://bytewise.invalid";

// Returns `next` if it's a same-origin path, else "/". Only paths that start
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
  if (next === FALLBACK || next === "/login" || next === "/signup") return page;
  return `${page}?${new URLSearchParams({ next })}`;
}
