import en from "@/messages/en.json";

const steps = [
  { title: en.homeStep1Title, body: en.homeStep1Body },
  { title: en.homeStep2Title, body: en.homeStep2Body },
  { title: en.homeStep3Title, body: en.homeStep3Body },
  { title: en.homeStep4Title, body: en.homeStep4Body },
  { title: en.homeStep5Title, body: en.homeStep5Body },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-between gap-10 px-5 py-10 sm:px-8 sm:py-16">
      <div className="flex flex-col gap-10">
        <header className="flex flex-col gap-3">
          <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
            {en.appName}
          </h1>
          <p className="text-lg font-medium leading-snug text-foreground sm:text-xl">
            {en.appLine}
          </p>
          <p className="max-w-prose text-base leading-relaxed text-muted">
            {en.homeProblem}
          </p>
        </header>

        <section aria-labelledby="how-it-works" className="flex flex-col gap-4">
          <h2
            id="how-it-works"
            className="text-sm font-semibold uppercase tracking-wider text-muted"
          >
            {en.homeStepsHeading}
          </h2>
          <ol className="flex flex-col gap-3">
            {steps.map((step, index) => (
              <li
                key={step.title}
                className="flex items-start gap-4 rounded-2xl border border-border bg-surface p-4"
              >
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground"
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold text-foreground">
                    {step.title}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-muted sm:text-base">
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <footer className="border-t border-border pt-6">
        <p className="text-sm leading-relaxed text-muted">{en.homeStatus}</p>
      </footer>
    </main>
  );
}
