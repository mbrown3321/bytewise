import { getTracks } from "@/lib/manifest";
import type { Track } from "./loader";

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

export function trackParams(tracks: readonly Track[] = getTracks()) {
  return orPlaceholder(
    tracks.map((track) => ({ track: track.slug })),
    { track: P },
  );
}

export function moduleParams(tracks: readonly Track[] = getTracks()) {
  return orPlaceholder(
    tracks.flatMap((track) =>
      track.modules.map((mod) => ({ track: track.slug, module: mod.slug })),
    ),
    { track: P, module: P },
  );
}

export function lessonParams(tracks: readonly Track[] = getTracks()) {
  return orPlaceholder(
    tracks.flatMap((track) =>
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
