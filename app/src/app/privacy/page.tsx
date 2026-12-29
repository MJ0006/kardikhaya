import type { Metadata } from "next";
import Link from "next/link";
import en from "@/messages/en.json";

export const metadata: Metadata = {
  title: `${en.privacyTitle} - ${en.appName}`,
};

const sections = [
  { title: en.privacySavedTitle, texts: [en.privacySaved] },
  { title: en.privacySeeTitle, texts: [en.privacySee] },
  { title: en.privacyFilesTitle, texts: [en.privacyFiles] },
  {
    title: en.privacyOthersTitle,
    texts: [en.privacySarvam, en.privacyTreg, en.privacyHosts, en.privacyYoutube],
  },
  { title: en.privacyDeleteTitle, texts: [en.privacyDelete] },
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-5 py-10 sm:px-8 sm:py-16">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-muted underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {en.backHome}
      </Link>
      <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
        {en.privacyTitle}
      </h1>
      {sections.map(({ title, texts }) => (
        <section
          key={title}
          className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-5"
        >
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {title}
          </h2>
          {texts.map((text) => (
            <p
              key={text}
              className="wrap-break-word text-base leading-relaxed text-foreground"
            >
              {text}
            </p>
          ))}
        </section>
      ))}
    </main>
  );
}
