import type { ReactNode } from "react";

export type StatusKind =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "passed"
  | "selected"
  | "max_iterations"
  | "neutral";

const styles: Record<StatusKind, string> = {
  pending: "bg-base-800 text-zinc-400 border-base-700",
  running: "bg-brand/15 text-brand border-brand/30",
  completed: "bg-pass/15 text-pass border-pass/30",
  failed: "bg-fail/15 text-fail border-fail/30",
  passed: "bg-pass/15 text-pass border-pass/30",
  selected: "bg-brand/15 text-brand border-brand/30",
  max_iterations: "bg-warn/15 text-warn border-warn/30",
  neutral: "bg-base-800 text-zinc-400 border-base-700",
};

const labels: Partial<Record<StatusKind, string>> = {
  max_iterations: "Max iterations",
};

export function StatusBadge({
  status,
  children,
  dot = false,
}: {
  status: StatusKind;
  children?: ReactNode;
  dot?: boolean;
}) {
  const label = children ?? labels[status] ?? status;
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider",
        styles[status],
      ].join(" ")}
    >
      {dot && (
        <span
          className={[
            "size-1.5 rounded-full",
            status === "running"
              ? "bg-brand animate-pulse"
              : status === "passed" || status === "completed"
                ? "bg-pass"
                : status === "failed"
                  ? "bg-fail"
                  : status === "max_iterations"
                    ? "bg-warn"
                    : "bg-zinc-500",
          ].join(" ")}
        />
      )}
      {label}
    </span>
  );
}
