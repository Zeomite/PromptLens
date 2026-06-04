export function ScoreCard({
  label,
  value,
  unit,
  hint,
  bar,
  tone = "default",
}: {
  label: string;
  value: string | number | null | undefined;
  unit?: string;
  hint?: string;
  bar?: number | null;
  tone?: "default" | "pass" | "fail" | "brand";
}) {
  const display =
    value === null || value === undefined || value === ""
      ? "—"
      : typeof value === "number"
        ? Number.isInteger(value)
          ? String(value)
          : value.toFixed(2)
        : value;

  const toneCls =
    tone === "pass"
      ? "text-pass"
      : tone === "fail"
        ? "text-fail"
        : tone === "brand"
          ? "text-brand"
          : "text-white";

  return (
    <div className="p-5 rounded-xl border border-base-800 bg-base-900/50">
      <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-1">{label}</p>
      <p className={`text-2xl font-semibold font-mono ${toneCls}`}>
        {display}
        {unit && value !== null && value !== undefined && (
          <span className="text-sm text-zinc-500 ml-1">{unit}</span>
        )}
      </p>
      {typeof bar === "number" && (
        <div className="mt-2 h-1 w-full bg-base-800 rounded-full overflow-hidden">
          <div
            className={`h-full ${tone === "fail" ? "bg-fail" : "bg-pass"}`}
            style={{ width: `${Math.max(0, Math.min(100, bar))}%` }}
          />
        </div>
      )}
      {hint && <p className="mt-2 text-[10px] text-zinc-500">{hint}</p>}
    </div>
  );
}
