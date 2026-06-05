import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogIn } from "lucide-react";
import type { ReactNode } from "react";
import { api } from "@/api";
import { Sidebar } from "@/components/Sidebar";

export function AuthGate({ children }: { children: ReactNode }): ReactNode {
  const queryClient = useQueryClient();
  const me = useQuery({
    queryKey: ["auth", "me"],
    queryFn: api.me,
    retry: false,
  });

  if (me.isLoading) {
    return <div className="min-h-screen bg-base-950" />;
  }

  if (me.isError || !me.data) {
    return (
      <div className="min-h-screen bg-base-950 text-zinc-300 flex items-center justify-center px-4">
        <div className="w-full max-w-sm border border-base-800 bg-base-900 p-6 rounded-lg">
          <div className="flex items-center gap-2.5">
            <div className="size-6 rounded bg-brand shadow-[0_0_18px_rgba(34,211,238,0.45)]" />
            <span className="font-semibold text-white tracking-tight text-base">PromptLens</span>
          </div>
          <h1 className="mt-6 text-xl font-semibold text-white">Sign in</h1>
          <p className="mt-2 text-sm text-zinc-500">
            Use your Google account to access your prompt workspace.
          </p>
          <button
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-bold text-base-950 hover:brightness-110"
            onClick={() => {
              window.location.href = api.googleLoginUrl();
            }}
          >
            <LogIn className="size-4" />
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-base-950 text-zinc-300">
      <Sidebar
        user={me.data}
        onLogout={async () => {
          await api.logout();
          queryClient.setQueryData(["auth", "me"], null);
          queryClient.clear();
          window.location.href = "/";
        }}
      />
      <main className="pl-60 min-h-screen">{children}</main>
    </div>
  );
}
