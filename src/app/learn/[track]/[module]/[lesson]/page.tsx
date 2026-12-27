import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExerciseLessonProvider } from "@/components/exercise/exercise-lesson";
import { LessonBody } from "@/components/lesson-body";
import { LessonPage } from "@/components/lesson-page";
import { LessonCompletion } from "@/components/progress/progress-slots";
import { readLessonSource } from "@/lib/content/loader";
import { getLesson, getTrack } from "@/lib/manifest";
import { adjacentLessons } from "@/lib/content/navigation";
import { lessonParams } from "@/lib/content/params";

export function generateStaticParams() {
  return lessonParams();
}

export async function generateMetadata({
  params,
}: PageProps<"/learn/[track]/[module]/[lesson]">): Promise<Metadata> {
  const { track, module, lesson: slug } = await params;
  const lesson = getLesson(track, module, slug);
  return lesson ? { title: lesson.title, description: lesson.summary } : {};
}

export default async function Page({
  params,
}: PageProps<"/learn/[track]/[module]/[lesson]">) {
  const { track: trackSlug, module, lesson: slug } = await params;
  const track = getTrack(trackSlug);
  const mod = track?.modules.find((m) => m.slug === module);
  const lesson = mod?.lessons.find((l) => l.slug === slug);
  if (!track || !mod || !lesson) notFound();

  return (
    <LessonPage
      track={track}
      mod={mod}
      lesson={lesson}
      {...adjacentLessons(track, lesson)}
      progress={<LessonCompletion lesson={lesson} />}
    >
      <ExerciseLessonProvider
        lesson={{
          id: lesson.id,
          track: track.slug,
          module: mod.slug,
          lesson: lesson.slug,
        }}
      >
        <LessonBody
          source={readLessonSource(lesson)}
          path={`content/${lesson.file}`}
        />
      </ExerciseLessonProvider>
    </LessonPage>
  );
}
