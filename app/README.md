# app - the KarDikhaya website

Each folder has one job. How to start the project is in the [main README](../README.md#setup).

```text
app/
├─ public/              icons and the file that lets phones install the site
├─ supabase/            database tables and access rules
├─ scripts/             checks we run by hand: API tests, topic quality, access, translation
│  ├─ people/           invented test people
│  └─ mine/             the owner's own test answers, recordings and files; never in Git
└─ src/
   ├─ app/              pages: start, interview, profile, day, sample
   │  ├─ auth/          finishes the Google login
   │  └─ api/           server routes; the only place that uses keys
   │     ├─ day/        ideas, topic, submission, feedback, content
   │     └─ coach/      talk in the app, phone call, evening call
   ├─ components/       parts that pages share: recorder, forms, image card, coach
   ├─ lib/              the logic: interview rules, Sarvam and treg calls, credits
   │  ├─ prompts/       what we ask the AI, one file per job
   │  └─ supabase/      database connections
   └─ messages/         buttons and labels, one file per language
```
