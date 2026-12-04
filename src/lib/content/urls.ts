// URLs for curriculum pages, built from slugs. Every link to a track,
// module, or lesson goes through these so the routes under app/learn and
// the links to them can't drift apart.

export const LEARN_PATH = "/learn";

export function trackHref(track: { slug: string }) {
  return `${LEARN_PATH}/${track.slug}`;
}

export function moduleHref(mod: { trackSlug: string; slug: string }) {
  return `${LEARN_PATH}/${mod.trackSlug}/${mod.slug}`;
}

export function lessonHref(lesson: {
  trackSlug: string;
  moduleSlug: string;
  slug: string;
}) {
  return `${LEARN_PATH}/${lesson.trackSlug}/${lesson.moduleSlug}/${lesson.slug}`;
}
