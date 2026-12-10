// Allows an empty shell for unknown slugs, since the pages below await `params`
// outside Suspense. Without this, they all return a 500 after revalidatePath().
// Known slugs stay prerendered, but the build no longer fails if one of these
// pages reads request data outside Suspense, so keep such reads inside it.
export const instant = false;

export default function TrackLayout({
  children,
}: LayoutProps<"/learn/[track]">) {
  return children;
}
