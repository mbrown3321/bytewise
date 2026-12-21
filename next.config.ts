import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Inlined at build time; see src/lib/version.ts.
  env: { APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? "" },
  // Pages under /learn and /git render unknown slugs at request time, and
  // the loaders then read and validate every file in content/ (and recipes/,
  // whose lesson links are checked against content/). The tracer only finds
  // the JSON files on its own, so ship the .mdx files too.
  outputFileTracingIncludes: {
    "/learn/**": ["./content/**/*"],
    "/git/**": ["./recipes/**/*", "./content/**/*"],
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
