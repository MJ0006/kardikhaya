export function Progress({
  label,
  done,
  total,
  now,
  names,
}: {
  label: string;
  done: number;
  total: number;
  now?: number;
  names?: string[];
}) {
  const pieceClass = (place: number) =>
    place === now
      ? "border-2 border-foreground"
      : place <= done
        ? "bg-accent"
        : "bg-border";

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-bold text-muted">{label}</p>
      {names ? (
        <div
          aria-hidden="true"
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: total }, (_, index) => (
            <div
              key={`piece-${index}`}
              className={`h-2 min-w-3 rounded-full ${pieceClass(index + 1)}`}
            />
          ))}
          {names.map((name, index) => (
            <span
              key={`name-${index}`}
              className={`min-w-0 wrap-break-word text-center text-xs leading-tight ${
                index + 1 === now ? "font-bold text-foreground" : "text-muted"
              }`}
            >
              {name}
            </span>
          ))}
        </div>
      ) : (
        <div
          aria-hidden="true"
          className="grid grid-cols-[repeat(auto-fit,minmax(0.75rem,1fr))] gap-1.5"
        >
          {Array.from({ length: total }, (_, index) => (
            <div
              key={index}
              className={`h-2 rounded-full ${pieceClass(index + 1)}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
