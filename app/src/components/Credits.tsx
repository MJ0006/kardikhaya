import en from "@/messages/en.json";

export function Credits({ left }: { left: number }) {
  return (
    <p className="text-sm font-medium text-muted">
      {en.credits.replace("{n}", String(left))}
    </p>
  );
}
