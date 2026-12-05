import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ModuleIndex } from "@/components/curriculum-index";
import { LessonCheck } from "@/components/progress/progress-slots";
import { getModule, getTrack } from "@/lib/content/loader";
import { moduleParams } from "@/lib/content/params";

export function generateStaticParams() {
  return moduleParams();
}

export async function generateMetadata({
  params,
}: PageProps<"/learn/[track]/[module]">): Promise<Metadata> {
  const { track, module } = await params;
  const mod = getModule(track, module);
  return mod ? { title: mod.title, description: mod.description } : {};
}

export default async function ModulePage({
  params,
}: PageProps<"/learn/[track]/[module]">) {
  const { track: trackSlug, module: moduleSlug } = await params;
  const track = getTrack(trackSlug);
  const mod = track?.modules.find((m) => m.slug === moduleSlug);
  if (!track || !mod) notFound();
  return (
    <ModuleIndex
      track={track}
      mod={mod}
      progress={(lesson) => <LessonCheck lesson={lesson} />}
    />
  );
}
