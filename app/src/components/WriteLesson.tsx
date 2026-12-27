"use client";

import { useRouter } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import en from "@/messages/en.json";

export function WriteLesson({ n, title, auto }: { n: number; title: string; auto?: boolean }) {
  const router = useRouter();

  return (
    <ActionButton
      auto={auto}
      label={en.writeLesson}
      url={`/api/day/${n}/choose`}
      body={{ title }}
      onDone={() => router.refresh()}
    />
  );
}
