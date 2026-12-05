import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TrackIndex } from "@/components/curriculum-index";
import { LessonsProgress } from "@/components/progress/progress-slots";
import { getTrack } from "@/lib/content/loader";
import { trackParams } from "@/lib/content/params";

export function generateStaticParams() {
  return trackParams();
}

export async function generateMetadata({
  params,
}: PageProps<"/learn/[track]">): Promise<Metadata> {
  const track = getTrack((await params).track);
  return track ? { title: track.title, description: track.description } : {};
}

export default async function TrackPage({
  params,
}: PageProps<"/learn/[track]">) {
  const track = getTrack((await params).track);
  if (!track) notFound();
  return (
    <TrackIndex
      track={track}
      progress={(mod) => (
        <LessonsProgress lessons={mod.lessons} title={mod.title} />
      )}
    />
  );
}
