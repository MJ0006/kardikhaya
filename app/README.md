# app - the KarDikhaya website

Each folder has one job. How to start the project is in the [main README](../README.md#setup).

```text
app/
├─ public/              icons and the file that lets phones install the site
├─ supabase/            database tables and access rules
├─ scripts/             checks we run by hand: API tests, topic quality, access, translation; and deleting a person's data
│  ├─ people/           invented test people
│  └─ mine/             the owner's own test answers, recordings and files; never in Git
└─ src/
   ├─ app/              pages: start, interview, profile, day, sample, privacy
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

## Delete a person's data

Run in `app/`:

```text
npx tsx --env-file=../.env scripts/delete-person.ts someone@example.com            shows what there is
npx tsx --env-file=../.env scripts/delete-person.ts someone@example.com --delete   deletes it for good
```

This deletes the account (along with profile and usage rows), answers, days, and uploaded files.
It does not delete copies kept by Sarvam: Sarvam deletes its copies of documents by itself after 45 days.
