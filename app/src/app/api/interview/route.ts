import { clean, HttpError, handle } from "@/lib/http";
import { next, openQuestion, type Answer } from "@/lib/interview";
import { languages } from "@/lib/languages";
import { LONG_ANSWER, condense } from "@/lib/notes";
import {
  depthCriteria,
  depthQuestion,
  depthQuestionMessages,
  depthQuestionSchema,
  followUpMessages,
  topicsMessages,
  topicsSchema,
  weakPointsMessages,
  weakPointsSchema,
  type DepthQuestionResult,
  type TopicsResult,
  type WeakPointsResult,
} from "@/lib/prompts/questions";
import { askJson, decide } from "@/lib/sarvam";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

const MAX_ANSWER = 100_000;
const MAX_WRITES = 2;
const ANSWER_COLUMNS =
  "n, round, topic, level, question, answer, notes, skipped, depth, follows";

export async function POST(request: Request) {
  return handle(async (userId) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new HttpError(400);
    }

    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new HttpError(400);
    }

    const record = body as Record<string, unknown>;
    const hasN = "n" in record && record.n !== undefined;
    const hasAnswer = "answer" in record && record.answer !== undefined;
    const hasSkip = "skip" in record && record.skip !== undefined;

    let rawN: number | null = null;
    let answer: string | null = null;
    let skip = false;
    // What the page tried to save before, when that failed.
    const earlier =
      typeof record.earlier === "string" ? clean(record.earlier) : null;

    if (!hasN) {
      if (hasAnswer || hasSkip) {
        throw new HttpError(400);
      }
    } else {
      if (
        typeof record.n !== "number" ||
        !Number.isInteger(record.n) ||
        record.n < 1
      ) {
        throw new HttpError(400);
      }
      rawN = record.n;

      if (hasAnswer === hasSkip) {
        throw new HttpError(400);
      }

      if (hasSkip) {
        if (record.skip !== true) {
          throw new HttpError(400);
        }
        skip = true;
      } else {
        if (typeof record.answer !== "string") {
          throw new HttpError(400);
        }
        const trimmed = clean(record.answer);
        if (trimmed.length === 0 || trimmed.length > MAX_ANSWER) {
          throw new HttpError(400);
        }
        answer = trimmed;
      }
    }

    const supabase = await createClient();
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("language, topics")
      .eq("user_id", userId)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile) {
      throw new HttpError(409);
    }

    const lang = languages.find((l) => l.code === profile.language);
    if (!lang) {
      throw new Error(`Unknown language code: ${profile.language}`);
    }

    let topics = (profile.topics ?? null) as string[] | null;

    async function loadRows(): Promise<Answer[]> {
      const { data, error } = await supabase
        .from("answers")
        .select(ANSWER_COLUMNS)
        .eq("user_id", userId)
        .order("n", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Answer[];
    }

    async function loadTopics(): Promise<string[] | null> {
      const { data, error } = await supabase
        .from("profiles")
        .select("topics")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        throw new HttpError(409);
      }
      return (data.topics ?? null) as string[] | null;
    }

    const admin = createAdminClient();
    let rows = await loadRows();

    // Save the sent answer or skip.
    if (rawN !== null) {
      let existing = rows.find((row) => row.n === rawN);

      if (existing) {
        if (skip && existing.round === "basics" && !existing.follows) {
          throw new HttpError(400);
        }
        if (existing.answer === null && !existing.skipped) {
          const { error: updateError } = await admin
            .from("answers")
            .update(skip ? { skipped: true } : { answer })
            .eq("user_id", userId)
            .eq("n", rawN)
            .is("answer", null)
            .eq("skipped", false);
          if (updateError) throw updateError;
        } else if (
          answer !== null &&
          existing.answer !== null &&
          existing.answer !== answer &&
          existing.answer === earlier
        ) {
          // This page saved it, but never got the reply, and they changed the text before trying again.
          const { error: changeError } = await admin
            .from("answers")
            .update({ answer, notes: null, depth: null })
            .eq("user_id", userId)
            .eq("n", rawN);
          if (changeError) throw changeError;
        }
      } else {
        const open = openQuestion(rows, topics, lang.code);
        if (!open || open === "write" || open.n !== rawN) {
          throw new HttpError(409);
        }
        if (skip && open.round === "basics" && !open.follows) {
          throw new HttpError(400);
        }
        const { error: insertError } = await admin.from("answers").upsert(
          {
            user_id: userId,
            n: open.n,
            round: open.round,
            topic: open.topic,
            level: open.level,
            question: open.question,
            follows: open.follows,
            answer: skip ? null : answer,
            skipped: skip,
          },
          { onConflict: "user_id,n", ignoreDuplicates: true },
        );
        if (insertError) throw insertError;
      }

      rows = await loadRows();
      existing = rows.find((row) => row.n === rawN);
      if (!existing) {
        throw new HttpError(409);
      }
      if (skip) {
        if (!existing.skipped || existing.answer !== null) {
          throw new HttpError(409);
        }
      } else if (existing.skipped || existing.answer !== answer) {
        throw new HttpError(409);
      }
    }

    // Shorten long answers before scoring depth so Prism sees the notes.
    const toCondense = rows.filter(
      (row) =>
        row.answer !== null &&
        row.answer.length > LONG_ANSWER &&
        row.notes === null,
    );
    if (toCondense.length > 0) {
      for (const row of toCondense) {
        try {
          const notes = await condense(
            userId,
            row.answer!,
            row.question,
            lang.name,
          );
          if (notes !== null) {
            const { error: updateError } = await admin
              .from("answers")
              .update({ notes })
              .eq("user_id", userId)
              .eq("n", row.n)
              .is("notes", null);
            if (updateError) throw updateError;
          }
        } catch (err) {
          console.error(err);
        }
      }
      rows = await loadRows();
    }

    // Score every answered depth row that has no score yet.
    const toScore = rows.filter(
      (row) =>
        row.round === "depth" &&
        row.answer !== null &&
        !row.skipped &&
        row.depth === null,
    );
    if (toScore.length > 0) {
      for (const row of toScore) {
        const res = await decide(
          userId,
          row.notes ?? row.answer!,
          depthQuestion(row.topic ?? ""),
          depthCriteria,
        );
        const { error: scoreError } = await admin
          .from("answers")
          .update({ depth: Math.round(res.score) })
          .eq("user_id", userId)
          .eq("n", row.n)
          .is("depth", null);
        if (scoreError) throw scoreError;
      }
      rows = await loadRows();
    }

    // Write what is missing so the next question can be shown (at most twice).
    let heard: string | undefined;
    let weakPoints: string[] | undefined;

    for (let writes = 0; writes < MAX_WRITES; writes++) {
      if (openQuestion(rows, topics, lang.code) !== "write") {
        break;
      }
      const step = next(rows, topics ?? []);
      if (!step || "question" in step) {
        break;
      }
      const nextN = rows.reduce((max, row) => Math.max(max, row.n), 0) + 1;

      if (step.follows) {
        const followed = rows.find((row) => row.n === step.follows);
        if (!followed) {
          throw new Error(`Missing followed answer row ${step.follows}`);
        }
        const res = await askJson<DepthQuestionResult>(
          userId,
          "follow_up",
          depthQuestionSchema(lang.name),
          followUpMessages(lang.name, followed, step.index, rows),
        );
        const { error: insertError } = await admin.from("answers").upsert(
          {
            user_id: userId,
            n: nextN,
            round: step.round,
            topic: step.topic,
            level: step.level,
            question: res.question,
            follows: step.follows,
          },
          { onConflict: "user_id,n", ignoreDuplicates: true },
        );
        if (insertError) throw insertError;
      } else if (topics === null) {
        const basics = rows.filter((row) => row.round === "basics");
        const res = await askJson<TopicsResult>(
          userId,
          "topics",
          topicsSchema(lang.name),
          topicsMessages(lang.name, basics),
        );
        const { data: updated, error: updateError } = await admin
          .from("profiles")
          .update({ topics: res.topics })
          .eq("user_id", userId)
          .is("topics", null)
          .select("topics");
        if (updateError) throw updateError;
        if (updated && updated.length > 0) {
          heard = res.heard;
        }
      } else if (step.round === "depth") {
        const basics = rows.filter((row) => row.round === "basics");
        const earlier = rows.filter((row) => row.round === "depth");
        const res = await askJson<DepthQuestionResult>(
          userId,
          "depth_question",
          depthQuestionSchema(lang.name),
          depthQuestionMessages(
            lang.name,
            step.topic ?? "",
            step.level ?? 1,
            basics,
            earlier,
          ),
        );
        const { error: insertError } = await admin.from("answers").upsert(
          {
            user_id: userId,
            n: nextN,
            round: "depth",
            topic: step.topic,
            level: step.level,
            question: res.question,
          },
          { onConflict: "user_id,n", ignoreDuplicates: true },
        );
        if (insertError) throw insertError;
      } else if (step.round === "weak") {
        const res = await askJson<WeakPointsResult>(
          userId,
          "weak_points",
          weakPointsSchema(lang.name),
          weakPointsMessages(lang.name, rows),
        );
        const weakRows = res.questions.map((question, i) => ({
          user_id: userId,
          n: nextN + i,
          round: "weak" as const,
          question,
        }));
        const { data: inserted, error: insertError } = await admin
          .from("answers")
          .upsert(weakRows, { onConflict: "user_id,n", ignoreDuplicates: true })
          .select("n");
        if (insertError) throw insertError;
        if (inserted && inserted.length > 0) {
          const { error: weakUpdateError } = await admin
            .from("profiles")
            .update({ weak_points: res.weak_points })
            .eq("user_id", userId);
          if (weakUpdateError) throw weakUpdateError;
          heard = res.heard;
          weakPoints = res.weak_points;
        }
      } else {
        throw new Error(`Unexpected write step: ${step.round}`);
      }

      rows = await loadRows();
      topics = await loadTopics();
    }

    const nextOpen = openQuestion(rows, topics, lang.code);
    if (!nextOpen) {
      return { done: true };
    }
    if (nextOpen === "write") {
      throw new Error("Could not prepare the next question");
    }

    return {
      ...nextOpen,
      ...(heard !== undefined ? { heard } : {}),
      ...(weakPoints !== undefined ? { weak_points: weakPoints } : {}),
    };
  });
}
