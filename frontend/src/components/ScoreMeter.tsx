export function ScoreMeter({ score, compact = false }: { score: number; compact?: boolean }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const tone =
    clamped >= 75
      ? "bg-emerald-500 text-emerald-200"
      : clamped >= 55
        ? "bg-detective-blue text-blue-200"
        : "bg-amber-500 text-amber-200";

  const barTone =
    clamped >= 75 ? "bg-emerald-400" : clamped >= 55 ? "bg-detective-blue" : "bg-amber-400";

  return (
    <div className={compact ? "min-w-[130px]" : "w-full"}>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-300">Potential AI Match Score</span>
        <span className={`rounded-md px-2 py-0.5 font-bold ${tone} bg-opacity-20`}>{clamped}%</span>
      </div>
      <div
        role="progressbar"
        aria-label="Potential AI match likelihood percentage"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2.5 w-full overflow-hidden rounded-full bg-navy-950 ring-1 ring-navy-700"
      >
        <div
          className={`h-full rounded-full transition-all duration-500 ${barTone}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
