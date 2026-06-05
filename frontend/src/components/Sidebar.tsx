import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, FileText, FlaskConical, Gauge, LogOut, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import type { AuthUser } from "@/types/api.types";

const items = [
  { label: "Dashboard", to: "/", icon: LayoutDashboard, match: (p: string): boolean => p === "/" },
  {
    label: "Prompts",
    to: "/prompts",
    icon: FileText,
    match: (p: string): boolean => p.startsWith("/prompts"),
  },
  {
    label: "Test Sets",
    to: "/test-sets",
    icon: FlaskConical,
    match: (p: string): boolean => p.startsWith("/test-sets"),
  },
  {
    label: "Evaluations",
    to: "/evals",
    icon: Gauge,
    match: (p: string): boolean => p.startsWith("/evals"),
  },
  {
    label: "Prompt Optimizer",
    to: "/improve",
    icon: Sparkles,
    match: (p: string): boolean => p.startsWith("/improve"),
  },
] as const;

export function Sidebar({
  user,
  onLogout,
}: {
  user: AuthUser;
  onLogout: () => void | Promise<void>;
}): ReactNode {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <aside className="fixed left-0 top-0 h-full w-60 border-r border-base-800 bg-base-900/60 backdrop-blur-xl z-40 flex flex-col">
      <div className="p-5">
        <div className="flex items-center gap-2.5">
          <div className="size-6 rounded bg-brand shadow-[0_0_18px_rgba(34,211,238,0.45)]" />
          <span className="font-semibold text-white tracking-tight text-base">PromptLens</span>
        </div>
      </div>

      <nav className="px-3 space-y-0.5 flex-1">
        <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 px-3 mb-2">
          Workspace
        </div>
        {items.map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={[
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                active
                  ? "bg-brand/10 text-brand border border-brand/20"
                  : "text-zinc-400 hover:bg-base-800 hover:text-zinc-200 border border-transparent",
              ].join(" ")}
            >
              <Icon className="size-4 shrink-0" strokeWidth={1.75} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-base-800">
        <div className="flex items-center gap-3">
          <div className="size-8 rounded-full bg-base-700 flex items-center justify-center text-[10px] font-bold text-white overflow-hidden">
            {user.avatar_url ? (
              <img src={user.avatar_url} alt="" className="size-full object-cover" />
            ) : (
              (user.name ?? user.email).slice(0, 2).toUpperCase()
            )}
          </div>
          <div className="min-w-0 flex-1 text-xs">
            <p className="truncate text-white font-medium leading-tight">
              {user.name ?? user.email}
            </p>
            <p className="truncate text-zinc-500 font-mono leading-tight">{user.email}</p>
          </div>
          <button
            className="size-8 rounded-md border border-base-700 text-zinc-400 hover:bg-base-800 hover:text-white flex items-center justify-center"
            onClick={() => void onLogout()}
            title="Sign out"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
