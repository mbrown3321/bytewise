import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProfileCard } from "@/components/profile/profile-card";
import {
  getPublicActivity,
  getPublicBadges,
  getPublicProfile,
} from "@/lib/profile/queries";

export async function generateMetadata({
  params,
}: PageProps<"/u/[username]">): Promise<Metadata> {
  const profile = await getPublicProfile((await params).username);
  if (!profile) return {};
  return { title: profile.display_name ?? profile.username };
}

export default function ProfilePage({ params }: PageProps<"/u/[username]">) {
  return (
    <div className="container-page py-16">
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Profile params={params} />
      </Suspense>
    </div>
  );
}

// Profiles change at any time, so this reads at request time. notFound()
// runs after the shell has streamed, so an unknown username shows the 404
// page with a noindex tag but a 200 status.
async function Profile({ params }: Pick<PageProps<"/u/[username]">, "params">) {
  const { username } = await params;
  const [profile, activity, badges] = await Promise.all([
    getPublicProfile(username),
    getPublicActivity(username),
    getPublicBadges(username),
  ]);
  if (!profile || !activity) notFound();
  return <ProfileCard profile={profile} activity={activity} badges={badges} />;
}
