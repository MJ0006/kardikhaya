"use client";

import { useRouter } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import en from "@/messages/en.json";

export function StartDay() {
  const router = useRouter();

  return (
    <ActionButton
      label={en.getIdeas}
      url="/api/day"
      body={{}}
      onDone={(reply) => {
        const { n } = reply as { n: number };
        router.push(`/day/${n}`);
      }}
      // Then the profile is not up to date, and only the profile page can bring it up to date.
      onError={(code) => {
        if (code === "wrong_state") {
          router.push("/profile");
          router.refresh();
        }
      }}
    />
  );
}
