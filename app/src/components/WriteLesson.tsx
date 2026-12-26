"use client";

import { useRouter } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import en from "@/messages/en.json";

export function WriteLesson({ n, title }: { n: number; title: string }) {
  const router = useRouter();

  return (
    <ActionButton
      label={en.writeLesson}
      url={`/api/day/${n}/choose`}
      body={{ title }}
      onDone={() => router.refresh()}
    />
  );
}
