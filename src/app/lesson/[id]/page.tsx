"use client";
import { use } from "react";
import Link from "next/link";
import { LessonRunner } from "@/components/LessonRunner";
import { useStudyHeartbeat, useApi } from "@/client/hooks";

export default function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const lessonId = decodeURIComponent(id);
  useStudyHeartbeat(null);
  const prof = useApi<any>("profile");
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-28 pt-4">
      <Link href="/roadmap" className="mb-3 inline-block text-sm text-ink-soft underline">Lộ trình</Link>
      <LessonRunner lessonId={lessonId} micAvailable={prof.data?.profile?.micAvailable} />
    </main>
  );
}
