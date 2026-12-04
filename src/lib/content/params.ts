import { getTracks } from "./loader";

// generateStaticParams for the curriculum routes under app/learn, so every
// track, module, and lesson page is prerendered at build time.

/**
 * With Cache Components, generateStaticParams must return at least one
 * entry or the build fails. While the curriculum has none, a route gets
 * this stand-in instead. It isn't a valid slug, so lookups miss and the
 * page renders its 404.
 */
export const PLACEHOLDER_SLUG = "__placeholder__";

const P = PLACEHOLDER_SLUG;

function orPlaceholder<T>(params: T[], placeholder: T): T[] {
  return params.length > 0 ? params : [placeholder];
}

export function trackParams(root?: string) {
  return orPlaceholder(
    getTracks(root).map((track) => ({ track: track.slug })),
    { track: P },
  );
}

export function moduleParams(root?: string) {
  return orPlaceholder(
    getTracks(root).flatMap((track) =>
      track.modules.map((mod) => ({ track: track.slug, module: mod.slug })),
    ),
    { track: P, module: P },
  );
}

export function lessonParams(root?: string) {
  return orPlaceholder(
    getTracks(root).flatMap((track) =>
      track.modules.flatMap((mod) =>
        mod.lessons.map((lesson) => ({
          track: track.slug,
          module: mod.slug,
          lesson: lesson.slug,
        })),
      ),
    ),
    { track: P, module: P, lesson: P },
  );
}
