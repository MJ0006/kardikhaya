# KarDikhaya

[![checks](https://github.com/MJ0006/kardikhaya/actions/workflows/checks.yml/badge.svg)](https://github.com/MJ0006/kardikhaya/actions/workflows/checks.yml)
[![licence](https://img.shields.io/badge/licence-PolyForm%20Noncommercial-f5b301)](LICENSE.md)

**Learn it. Do it. Show it.** (*Kar dikhaya* is Hindi for "did it and showed it".)

A voice-first tutor for any skill, in your own language. It interviews you, maps your personal brand, brings you fresh ideas with one topic
to learn and one task to apply it, checks the work you did, and helps you share it.

**Try it:** https://kardikhaya.vercel.app

**Demo video:** https://youtu.be/CRTXbftj2cw

> **Status, 29 December 2026:** submitted to the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon), track "Learn a New Skill".
>
> - **Online:** the whole way from the first talk to the finished post, in 11 languages. You talk or type, and can add links and documents of your work. You get a profile with a brand map, new ideas every day, and a lesson in small steps from real web pages and videos, with one task. You can talk to a voice coach when you are stuck. You hand in your work as text, voice, a link, photos, a PDF or a Word file, and get feedback that the next day builds on. Finished work becomes posts, an image, a script for a short video and a YouTube video in chapters, with a voice-over in your own voice.
> - **Without signing in:** [a finished example](https://kardikhaya.vercel.app/sample).
> - **Built, but not switched on yet:** the coach calling your phone.

## Why

It is easy to collect courses, videos and notes, and have nothing to show for them. Courses are not written for you, nothing makes you apply what
you learned, and nobody asks whether you did.

## How it works

1. **Talk.** Tell the app what you know, where you struggle and what you want, and add links or documents of your work. Take as long as you like, and finish later if you want.
2. **Learn.** Get new ideas picked for you every day. Choose one, and the app reads web pages and YouTube videos about it and turns them into a lesson in small steps, each with its link or video and a question.
3. **Apply.** Do one task that uses it, or set your own.
4. **Prove.** Send your work as text, voice, a link, a document or photos, and get feedback on it.
5. **Get help.** Talk to a voice coach who knows today's task. At the end it asks what you learned.
6. **Share.** Turn finished work into posts, an image, and scripts for a short video and a YouTube video. An AI copy of your voice can read them, only with your consent.

The next topic builds on the feedback from the last one.

## Use of Sarvam AI

| Product | Job | State |
|---|---|---|
| Sarvam 105B | interview questions, brand map, ideas, lessons, feedback, posts, video scripts | online |
| Dictate | spoken answers into clean text | online |
| Sarvam Prism | how deep an answer goes, whether the task was really applied, whether a post tells only what you did, and whether a note from your link is about you | online |
| Bulbul | reads questions, lessons and scripts aloud | online |
| Document AI | reads documents, and the words in photos | online |
| Token Factory | looks at submitted photos | online |
| Content Studio | voice-over in your own voice, only with your consent | online |
| Mayura | buttons and menus in 11 languages | tried with real calls, not in the app yet; the buttons are English |
| Voice Agents | the coach: helps with today's task and asks what you learned | online in the browser; phone calls are built, not switched on yet |

The calls are in [app/src/lib/sarvam.ts](app/src/lib/sarvam.ts), those of the coach in [coach.ts](app/src/lib/coach.ts) and [phone.ts](app/src/lib/phone.ts).

## How the parts fit together

```mermaid
flowchart LR
  B["Browser: text, voice, photos, files"] --> R["Next.js routes on Vercel"]
  R --> C["Credits: every paid call is counted first"]
  C --> S["Sarvam: text, speech, documents, photos"]
  C --> T["treg: web pages and videos"]
  R <--> D[("Supabase: people read only their own rows")]
  B <--> V["Sarvam Voice Agents: the coach"]
```

The keys stay on the server. For a talk with the coach, the server checks the credits and gives the browser an address for that one talk.

## Languages

English, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu.

## Built with

Next.js, Supabase and Vercel, with [treg](https://github.com/superdesigndev/treg) for web research.

## Setup

You need Node.js 22.9 or newer, a [Sarvam API key](https://indus.sarvam.ai/key-management), a free [Supabase](https://supabase.com) project and a Google OAuth client.
A [treg](https://treg.to) token is optional: without it, lessons have no links.

1. Get the code.

   ```bash
   git clone https://github.com/MJ0006/kardikhaya.git
   cd kardikhaya
   cp app/.env.example .env
   cd app
   npm install
   ```

2. Fill in `.env` in the top folder. Git ignores it. The names not listed here are for later features and can stay empty.

   | Name | Value |
   |---|---|
   | `SARVAM_API_KEY` | your Sarvam key |
   | `NEXT_PUBLIC_SUPABASE_URL` | the address of your Supabase project |
   | `NEXT_PUBLIC_SUPABASE_KEY` | its publishable key |
   | `SUPABASE_SECRET_KEY` | its secret key |
   | `DAILY_RUPEE_CAP` | the most the app may spend on Sarvam in 24 hours, in rupees, for example `150`. Empty means no paid calls |
   | `TREG_TOKEN` | optional |
   | `COACH_API_KEY`, `COACH_ORG`, `COACH_WORKSPACE`, `COACH_APP` | optional: your own agent in Sarvam Voice Agents. Without all four, the app shows no coach |
   | `COACH_VERSION`, `COACH_CONNECTION`, `COACH_NUMBER`, `COACH_SECRET`, `CRON_SECRET` | optional: the agent's version, a phone line in Voice Agents, its number, and two long random texts of your own. Without them, the coach does not call phones |

3. In Supabase, open the SQL editor and run [app/supabase/schema.sql](app/supabase/schema.sql). It makes the tables and the access rules.
4. In the Google Cloud console, make an OAuth client for a web application. Its redirect address is your Supabase address followed by `/auth/v1/callback`.
5. In Supabase, open Authentication. Turn on Google with the client's ID and secret, and add `http://localhost:3000/auth/callback` to the redirect URLs.
6. In `app/`, run `npm run dev` and open http://localhost:3000.

## Checks

Run them in `app/`. The first five need no keys, and GitHub runs the first three after every push.

| Command | What it shows | 29 December 2026 |
|---|---|---|
| `npm test` | the logic: interview, credits, feedback, files, voice. And every server route refuses strangers | 216 tests pass |
| `npm run lint` | code style | clean |
| `npm run typecheck` | types | clean |
| `node scripts/smoke.mjs` | the live site answers | 5 of 5 pages |
| `npx lighthouse https://kardikhaya.vercel.app --only-categories=accessibility` | a screen reader and a keyboard can use the public pages | 100 of 100 on the start page, the example and "Your data" |
| `npx tsx --env-file=../.env scripts/check-access.ts` | people can read only their own data, and only the server can write. It makes two test users and deletes them | 52 of 52 |
| `npx tsx --env-file=../.env scripts/check-apis.ts` | every service answers. It uses a little credit | run it with your own keys |

## Notes for the Sarvam team

What came up while building, and what the app does about it.

1. **Types in `sarvamai` 1.1.25.** The voices `sreejith_ml_customer` (Malayalam) and `ipsita_or_customer` (Odia) work, but `TextToSpeechSpeaker` does not list them. The app casts the type.
2. **60 calls a minute for the whole key.** Two visitors at the same time used them up for more than 20 seconds. The app waits 5 seconds and asks again, up to 10 times.
3. **`sarvam-105b` and blank space.** With a JSON schema it sometimes starts a new line and then writes blank space without end. The app asks for JSON on one line and sets `stop: ["\n"]`.
4. **`sarvam-105b` and lost calls.** Most answers take 1 to 10 seconds, but about one call in some hundreds never comes back. The app stops after 25 seconds and asks again.
5. **Document AI is fast, the waiting is not.** 25 pages took 4 seconds. The app has to ask whether a document is ready, and does so every 5 seconds.

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE.md). In short:

- You may use, change and share the code for everything that is not business.
- You may not sell it or use it for business.
- **White label:** do you want to sell KarDikhaya under your own name? Write to mohanjayanth8903@gmail.com first. With my permission you may do it for a donation. You choose the amount, from 1 US dollar.

What counts is the text in [LICENSE.md](LICENSE.md). The folder `.claude/skills/icm-architect` is the work of somebody else and has its own licence.
