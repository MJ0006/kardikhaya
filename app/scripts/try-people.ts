import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { factsFrom } from "../src/lib/facts";
import { fixedQuestions, next, type Answer } from "../src/lib/interview";
import { languages, type LanguageCode } from "../src/lib/languages";
import { pagesFor, pickIdeas } from "../src/lib/pick";
import {
  ideasMessages,
  ideasSchema,
  withProject,
  type Idea,
} from "../src/lib/prompts/ideas";
import { lessonMessages, lessonSchema, type Lesson } from "../src/lib/prompts/lesson";
import {
  mapMessages,
  mapSchema,
  profileMessages,
  profileSchema,
  toProfile,
  type BrandMap,
  type Profile,
  type RawProfile,
} from "../src/lib/prompts/profile";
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
} from "../src/lib/prompts/questions";
import { askJson, decide } from "../src/lib/sarvam";
import { search } from "../src/lib/treg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

type PersonFile = {
  language: LanguageCode;
  topics: string[];
  weak_points: string[];
  answers: Answer[];
};

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function isExactQuote(phrase: string, answers: Answer[]): boolean {
  return answers.some((a) => a.answer !== null && a.answer.includes(phrase));
}

async function save(filePath: string, data: PersonFile): Promise<void> {
  await writeFile(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function renderReport(
  name: string,
  data: PersonFile,
  profile: Profile,
  map: BrandMap,
  trendResults: { title: string; url: string }[],
  ideas: Idea[],
  pages: { title: string; url: string }[],
  lesson: Lesson,
  timings: { label: string; seconds: number }[],
): string {
  const firstIdea = ideas[0];
  const totalWords = wordCount(lesson.paragraphs.join(" "));
  const lines: string[] = [];

  lines.push(`# ${name} (${data.language})`, "");
  lines.push("## Timings", "");
  for (const t of timings) {
    lines.push(`- ${t.label}: ${t.seconds.toFixed(1)}s`);
  }

  lines.push("", "## Profile", "");
  lines.push(`- **First name:** ${profile.first_name || "(empty)"}`);
  lines.push(`- **Brand:** ${profile.brand}`);
  lines.push(`- **Skill focus:** ${profile.skill_focus}`);
  lines.push(`- **Goal:** ${profile.goal}`);
  lines.push(`- **Summary:** ${profile.summary}`);
  lines.push(
    "- **Projects:**",
    ...profile.projects.flatMap((x) => [
      `  - ${x.name} (for ${x.for_whom})`,
      `    ${x.experience}`,
    ]),
  );
  lines.push("- **Known:**", ...profile.known.map((x) => `  - ${x}`));
  lines.push("- **Gaps:**", ...profile.gaps.map((x) => `  - ${x}`));
  lines.push("- **Tried without success:**", ...profile.tried.map((x) => `  - ${x}`));
  lines.push("- **Interests:**", ...profile.interests.map((x) => `  - ${x}`));
  lines.push("- **Phrases:**");
  for (const phrase of profile.phrases) {
    const flag = isExactQuote(phrase, data.answers) ? "" : " — NOT A QUOTE";
    lines.push(`  - "${phrase}"${flag}`);
  }

  lines.push("", "## Map", "");
  lines.push(`- **Who you help:** ${map.who_you_help}`);
  lines.push(`- **Point A:** ${map.point_a}`);
  lines.push(`- **Point B:** ${map.point_b}`);
  lines.push(`- **One line:** ${map.one_line}`);
  lines.push(`- **Trend phrase:** ${map.trend_phrase}`);
  lines.push("- **Pillars:**");
  for (const pillar of map.pillars) {
    lines.push(`  - **${pillar.name}:** ${pillar.subtopics.join("; ")}`);
  }
  lines.push("- **Next steps:**", ...map.next_steps.map((s) => `  - ${s}`));

  lines.push("", "## Trend Search Results", "");
  if (trendResults.length === 0) {
    lines.push("(none)");
  } else {
    trendResults.forEach((r, i) => lines.push(`${i + 1}. [${r.title}](${r.url})`));
  }

  lines.push("", "## Ideas", "");
  ideas.forEach((idea, i) => {
    lines.push(`### ${i + 1}. ${idea.title}`, "");
    lines.push(`- **Gap:** ${idea.gap}`);
    lines.push(`- **Project:** ${idea.project}`);
    lines.push(`- **Learn:** ${idea.learn}`);
    lines.push(`- **Why you:** ${idea.why_you}`);
    lines.push(`- **Pillar:** ${idea.pillar}`);
    lines.push(`- **Subtopic:** ${idea.subtopic}`);
    lines.push(`- **Search:** ${idea.trade} ${idea.search_phrase}`, "");
  });

  lines.push("## Lesson (Idea 1)", "");
  lines.push(`**Chosen idea:** ${firstIdea.title}`, "");
  lines.push(`**Word count:** ${totalWords} words`, "");
  lesson.paragraphs.forEach((p, i) => {
    lines.push(`**Paragraph ${i + 1} (${wordCount(p)} words):**`, p, "");
  });

  lines.push("### Steps", "");
  lesson.steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
  lines.push("", `### Task (${lesson.minutes} minutes)`, "", lesson.task);
  lines.push("", "### Done when", "", lesson.done_when);
  lines.push("", `### Submit as`, "", lesson.submit_as.join(", "));
  lines.push("", "### Record", "");
  for (const rec of lesson.record) {
    lines.push(`- **${rec.how}:** ${rec.what}`);
  }

  lines.push("", "### Pages", "");
  if (pages.length === 0) {
    lines.push("(none)");
  } else {
    pages.forEach((p) => lines.push(`- [${p.title}](${p.url})`));
  }
  lines.push("");

  return lines.join("\n");
}

async function main() {
  const name = process.argv[2];
  if (!name) {
    console.error("Usage: npx tsx --env-file=../.env scripts/try-people.ts <name>");
    process.exitCode = 1;
    return;
  }

  const mineDir = path.join(__dirname, "mine");
  const minePath = path.join(mineDir, `${name}.json`);
  const peoplePath = path.join(__dirname, "people", `${name}.json`);
  const filePath = existsSync(minePath) ? minePath : peoplePath;
  if (!existsSync(filePath)) {
    console.error(`File not found: ${minePath} or ${peoplePath}`);
    process.exitCode = 1;
    return;
  }

  const data = JSON.parse(await readFile(filePath, "utf8")) as PersonFile;
  const lang = languages.find((l) => l.code === data.language);
  const languageName = lang?.name ?? "English";

  // 1. Score every answered depth row that has no depth yet.
  let scoredAny = false;
  for (const row of data.answers) {
    if (
      row.round === "depth" &&
      row.answer !== null &&
      !row.skipped &&
      row.depth === null
    ) {
      const res = await decide(
        null,
        row.notes ?? row.answer,
        depthQuestion(row.topic ?? ""),
        depthCriteria,
      );
      row.depth = Math.round(res.score);
      scoredAny = true;
    }
  }
  if (scoredAny) {
    await save(filePath, data);
  }

  // 2. If the 4 basics are answered and topics is empty, make topics.
  const basics = data.answers.filter((a) => a.round === "basics");
  if (
    basics.length >= 4 &&
    basics.every((a) => a.answer !== null || a.skipped) &&
    data.topics.length === 0
  ) {
    const res = await askJson<TopicsResult>(
      null,
      "topics",
      topicsSchema(languageName),
      topicsMessages(languageName, basics),
    );
    data.topics = res.topics;
    console.log(res.heard);
    await save(filePath, data);
  }

  // 3. Call next.
  const step = next(data.answers, data.topics);
  if (step !== null) {
    if ("question" in step) {
      console.log(step.question);
      return;
    }

    const nextN = data.answers.reduce((m, a) => Math.max(m, a.n), 0) + 1;

    if (step.follows) {
      const last = data.answers.find((a) => a.n === step.follows)!;
      const res = await askJson<DepthQuestionResult>(
        null,
        "follow_up",
        depthQuestionSchema(languageName),
        followUpMessages(languageName, last, step.index, data.answers),
      );
      data.answers.push({
        n: nextN,
        round: step.round,
        topic: step.topic,
        level: step.level,
        question: res.question,
        answer: null,
        notes: null,
        skipped: false,
        depth: null,
        follows: step.follows,
      });
      await save(filePath, data);
      console.log(res.question);
      return;
    }

    if (
      step.round === "basics" ||
      step.round === "open" ||
      step.round === "direction"
    ) {
      const question = fixedQuestions[step.round][data.language][step.index];
      data.answers.push({
        n: nextN,
        round: step.round,
        topic: null,
        level: null,
        question,
        answer: null,
        notes: null,
        skipped: false,
        depth: null,
      });
      await save(filePath, data);
      console.log(question);
      return;
    }

    if (step.round === "depth") {
      const earlier = data.answers.filter((a) => a.round === "depth");
      const res = await askJson<DepthQuestionResult>(
        null,
        "depth_question",
        depthQuestionSchema(languageName),
        depthQuestionMessages(
          languageName,
          step.topic ?? "",
          step.level ?? 1,
          basics,
          earlier,
        ),
      );
      data.answers.push({
        n: nextN,
        round: "depth",
        topic: step.topic,
        level: step.level,
        question: res.question,
        answer: null,
        notes: null,
        skipped: false,
        depth: null,
      });
      await save(filePath, data);
      console.log(res.question);
      return;
    }

    const res = await askJson<WeakPointsResult>(
      null,
      "weak_points",
      weakPointsSchema(languageName),
      weakPointsMessages(languageName, data.answers),
    );
    data.weak_points = res.weak_points;
    res.questions.forEach((question, i) => {
      data.answers.push({
        n: nextN + i,
        round: "weak",
        topic: null,
        level: null,
        question,
        answer: null,
        notes: null,
        skipped: false,
        depth: null,
      });
    });
    await save(filePath, data);
    console.log(res.heard);
    res.weak_points.forEach((wp) => console.log(`- ${wp}`));
    res.questions.forEach((q, i) => console.log(`${i + 1}. ${q}`));
    return;
  }

  // 4. Finished interview: build profile, map, searches, ideas, and lesson.
  const timings: { label: string; seconds: number }[] = [];
  async function timed<T>(label: string, fn: () => Promise<T>): Promise<T> {
    const start = Date.now();
    const value = await fn();
    timings.push({ label, seconds: (Date.now() - start) / 1000 });
    return value;
  }

  const answered = data.answers.filter((a) => a.answer !== null);
  const told = await timed("facts", () =>
    factsFrom(null, languageName, answered),
  );
  const raw = await timed("profile", () =>
    askJson<RawProfile>(
      null,
      "profile",
      profileSchema,
      profileMessages(languageName, told.facts),
    ),
  );
  const profile = toProfile(raw, told);
  const map = await timed("map", () =>
    askJson<BrandMap>(
      null,
      "map",
      mapSchema,
      mapMessages(languageName, profile),
    ),
  );
  const trendResults = await timed("search(trend)", () =>
    search(null, map.trend_phrase),
  );
  const ideasRes = await timed("ideas", () =>
    askJson<{ ideas: Idea[] }>(
      null,
      "ideas",
      ideasSchema(
        map.pillars.map((p) => p.name),
        profile.gaps,
        profile.projects,
        5,
      ),
      ideasMessages(
        languageName,
        profile,
        map,
        [],
        null,
        trendResults.map((r) => r.title),
      ),
    ),
  );
  const ideas = await timed("pick ideas", () =>
    pickIdeas(null, ideasRes.ideas, profile.tried, []),
  );
  const firstIdea = ideas[0];
  const pages = await timed("pages", () => pagesFor(null, firstIdea));
  const lesson = await timed("lesson", () =>
    askJson<Lesson>(
      null,
      "lesson",
      lessonSchema,
      lessonMessages(
        languageName,
        withProject(firstIdea, profile.projects),
        profile,
        null,
        false,
      ),
    ),
  );


  await mkdir(mineDir, { recursive: true });
  const outPath = path.join(mineDir, `out-${name}.md`);
  await writeFile(
    outPath,
    renderReport(
      name,
      data,
      profile,
      map,
      trendResults,
      ideas,
      pages,
      lesson,
      timings,
    ),
    "utf8",
  );

  console.log(outPath);
  for (const t of timings) {
    console.log(`${t.label}: ${t.seconds.toFixed(1)}s`);
  }
}

main();
