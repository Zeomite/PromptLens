import type { ReactNode } from "react";

export function PageHeader({
  crumbs,
  badge,
  actions,
}: {
  crumbs: Array<{ label: string; highlight?: boolean }>;
  badge?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="h-16 border-b border-base-800 flex items-center justify-between px-8 bg-base-950/80 sticky top-0 backdrop-blur-md z-30">
      <div className="flex items-center gap-3 min-w-0">
        <h1 className="text-sm font-medium text-zinc-400 truncate">
          {crumbs.map((c, i) => (
            <span key={i}>
              {i > 0 && <span className="mx-1.5 text-zinc-600">/</span>}
              <span className={c.highlight ? "text-white" : ""}>{c.label}</span>
            </span>
          ))}
        </h1>
        {badge && (
          <span className="px-2 py-0.5 rounded bg-base-800 text-[10px] font-bold uppercase tracking-wider text-zinc-400 font-mono">
            {badge}
          </span>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}
