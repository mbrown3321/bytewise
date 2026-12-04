import type { Metadata } from "next";
import { TracksIndex } from "@/components/curriculum-index";
import { getTracks } from "@/lib/content/loader";

export const metadata: Metadata = {
  title: "Tracks",
  description:
    "Every Bytewise track, from your first program to the computer science behind everyday code.",
};

export default function LearnPage() {
  return <TracksIndex tracks={getTracks()} />;
}
