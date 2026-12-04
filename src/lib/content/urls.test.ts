import { expect, it } from "vitest";
import { LEARN_PATH, lessonHref, moduleHref, trackHref } from "./urls";

it("builds curriculum URLs from slugs", () => {
  expect(LEARN_PATH).toBe("/learn");
  expect(trackHref({ slug: "foundations" })).toBe("/learn/foundations");
  expect(moduleHref({ trackSlug: "foundations", slug: "basics" })).toBe(
    "/learn/foundations/basics",
  );
  expect(
    lessonHref({
      trackSlug: "foundations",
      moduleSlug: "basics",
      slug: "variables",
    }),
  ).toBe("/learn/foundations/basics/variables");
});
