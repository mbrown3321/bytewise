// Allows an empty shell for unknown slugs, since the page awaits `params`
// outside Suspense, as /learn/[track]/layout.tsx does for lessons. Known
// recipes stay prerendered.
export const instant = false;

export default function RecipeLayout({
  children,
}: LayoutProps<"/git/[recipe]">) {
  return children;
}
