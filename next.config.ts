import type { NextConfig } from "next";

// Without it the site works but can't save progress, so fail the deploy
// instead (src/lib/supabase/admin.ts). Previews still build without it.
if (
  process.env.VERCEL_ENV === "production" &&
  !process.env.SUPABASE_SECRET_KEY
) {
  throw new Error("Set SUPABASE_SECRET_KEY in Vercel. See .env.example.");
}

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Inlined at build time; see src/lib/version.ts.
  env: { APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? "" },
  // Lesson and recipe pages read their .mdx body when they render, which
  // can happen at runtime too (after a revalidation, MAT-198). Everything
  // else about content/ and recipes/ comes from the manifest bundled with
  // the server (src/lib/manifest), so only the bodies ship as files.
  outputFileTracingIncludes: {
    "/learn/**": ["./content/**/*.mdx"],
    "/git/**": ["./recipes/**/*.mdx"],
  },
  // The Containers and Databases modules moved from CS for Working Devs to
  // Developer tools (MAT-240). Old links and bookmarks keep working.
  async redirects() {
    return ["containers", "databases"].map((module) => ({
      source: `/learn/cs-for-working-devs/${module}/:path*`,
      destination: `/learn/developer-tools/${module}/:path*`,
      permanent: true,
    }));
  },
  // Cross-origin isolation, so the Python runner can use SharedArrayBuffer to
  // pause on input() (MAT-110). It's site-wide because client-side navigation
  // keeps the document it started in, so headers on lesson routes alone would
  // only apply after a full reload. COEP `credentialless` (not `require-corp`)
  // still loads cross-origin images such as profile avatars from any host,
  // just without cookies. Browsers without credentialless support (Safari)
  // ignore it and stay unisolated, so input() there raises a friendly error.
  // COOP same-origin cuts the link to cross-origin popups; auth uses
  // redirects, not popups.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
        ],
      },
      {
        // Versioned by scripts/copy-pyodide.mjs, so a file never changes.
        source: "/pyodide/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
