"use client";

import { useRouter } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import en from "@/messages/en.json";

export function BuildProfile() {
  const router = useRouter();

  return (
    <ActionButton
      auto
      label={en.profileMake}
      url="/api/profile"
      body={{}}
      onDone={() => router.refresh()}
    />
  );
}
