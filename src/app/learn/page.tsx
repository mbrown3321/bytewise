import type { Metadata } from "next";
import { TracksIndex } from "@/components/curriculum-index";
import { LessonsProgress } from "@/components/progress/progress-slots";
import { getTracks } from "@/lib/content/loader";

export const metadata: Metadata = {
  title: "Tracks",
  description:
    "Every Bytewise track: your first program, the computer science behind everyday code, and the tools developers use every day.",
};

export default function LearnPage() {
  return (
    <TracksIndex
      tracks={getTracks()}
      progress={(track) => (
        <LessonsProgress
          lessons={track.modules.flatMap((m) => m.lessons)}
          title={track.title}
        />
      )}
    />
  );
}
