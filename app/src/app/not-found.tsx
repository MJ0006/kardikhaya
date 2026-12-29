import Link from "next/link";
import en from "@/messages/en.json";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-5 py-10 sm:px-8 sm:py-16">
      <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
        {en.notFoundTitle}
      </h1>
      <p className="text-base leading-relaxed text-foreground">
        {en.notFoundBody}
      </p>
      <Link
        href="/"
        className="inline-flex min-h-11 items-center justify-center self-start rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {en.backHome}
      </Link>
    </main>
  );
}
