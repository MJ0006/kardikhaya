"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ActionButton } from "@/components/ActionButton";
import { languages, type LanguageCode } from "@/lib/languages";
import en from "@/messages/en.json";

export function StartForm({
  savedLanguage,
}: {
  savedLanguage?: LanguageCode;
}) {
  const router = useRouter();
  const selectId = useId();
  const [language, setLanguage] = useState<LanguageCode>(
    savedLanguage ?? "en-IN",
  );

  return (
    <div className="flex flex-col gap-3">
      <label
        htmlFor={selectId}
        className="text-sm font-semibold text-foreground"
      >
        {en.languageLabel}
      </label>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <select
          id={selectId}
          value={language}
          onChange={(e) => setLanguage(e.target.value as LanguageCode)}
          className="min-h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:w-auto sm:min-w-48"
        >
          {languages.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.name}
            </option>
          ))}
        </select>
        <ActionButton
          label={savedLanguage ? en.changeLanguage : en.start}
          url="/api/start"
          body={{ language }}
          onDone={() => {
            if (savedLanguage) {
              router.refresh();
            } else {
              router.push("/interview");
            }
          }}
        />
      </div>
    </div>
  );
}
