"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ActionButton } from "@/components/ActionButton";
import en from "@/messages/en.json";

const MAX_EDIT = 500;

export function EditProfile({
  skill: initialSkill,
  goal: initialGoal,
}: {
  skill: string;
  goal: string;
}) {
  const router = useRouter();
  const headingId = useId();
  const skillId = useId();
  const goalId = useId();
  const [skill, setSkill] = useState(initialSkill);
  const [goal, setGoal] = useState(initialGoal);

  const skillChanged = skill.trim() !== initialSkill.trim();
  const goalChanged = goal.trim() !== initialGoal.trim();
  const body: { skill?: string; goal?: string } = {};
  if (skillChanged) body.skill = skill;
  if (goalChanged) body.goal = goal;

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5"
    >
      <div className="flex flex-col gap-1">
        <h2
          id={headingId}
          className="text-xl font-bold tracking-tight text-foreground"
        >
          {en.editTitle}
        </h2>
        <p className="text-sm leading-relaxed text-muted">{en.editHint}</p>
      </div>

      <div className="flex flex-col gap-2">
        <label
          htmlFor={skillId}
          className="text-sm font-semibold text-foreground"
        >
          {en.editSkill}
        </label>
        <textarea
          id={skillId}
          rows={3}
          value={skill}
          onChange={(e) => setSkill(e.target.value)}
          maxLength={MAX_EDIT}
          className="min-h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
      </div>

      <div className="flex flex-col gap-2">
        <label
          htmlFor={goalId}
          className="text-sm font-semibold text-foreground"
        >
          {en.editGoal}
        </label>
        <textarea
          id={goalId}
          rows={3}
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          maxLength={MAX_EDIT}
          className="min-h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
      </div>

      <ActionButton
        label={en.saveEdit}
        url="/api/profile"
        method="PATCH"
        body={body}
        disabled={!skillChanged && !goalChanged}
        onDone={() => router.refresh()}
      />
    </section>
  );
}
