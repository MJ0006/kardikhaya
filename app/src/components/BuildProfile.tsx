"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionButton } from "@/components/ActionButton";
import en from "@/messages/en.json";

export function BuildProfile({ title }: { title: string }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  return (
    <>
      <h1 className="wrap-break-word text-2xl font-bold leading-snug tracking-tight text-foreground sm:text-3xl">
        {failed ? en.profileFailed : title}
      </h1>
      <ActionButton
        auto
        label={en.profileMake}
        url="/api/profile"
        body={{}}
        onStart={() => setFailed(false)}
        onDone={() => router.refresh()}
        onError={() => setFailed(true)}
      />
    </>
  );
}
