import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Pages under /learn render unknown slugs at request time, and the content
  // loader then reads and validates every file in content/. The tracer only
  // finds curriculum.json on its own, so ship the lesson files too.
  outputFileTracingIncludes: {
    "/learn/**": ["./content/**/*"],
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
