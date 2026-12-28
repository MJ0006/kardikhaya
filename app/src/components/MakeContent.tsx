"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionButton } from "@/components/ActionButton";
import en from "@/messages/en.json";

export function MakeContent({
  n,
  kind,
}: {
  n: number;
  kind: "posts" | "video";
}) {
  const router = useRouter();
  const [tooLittle, setTooLittle] = useState(false);

  if (tooLittle) {
    return (
      <p role="status" className="text-base leading-relaxed text-foreground">
        {en.contentTooLittle}
      </p>
    );
  }

  return (
    <ActionButton
      label={kind === "posts" ? en.postsMake : en.videoMake}
      url={`/api/day/${n}/content`}
      body={{ kind }}
      onDone={(reply) => {
        if (typeof reply !== "object" || reply === null) return;
        const data = reply as { done?: boolean; too_little?: boolean };
        if (data.too_little) {
          setTooLittle(true);
          return;
        }
        if (data.done) {
          router.refresh();
        }
      }}
    />
  );
}
