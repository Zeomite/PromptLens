import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  FileText,
  FlaskConical,
  Gauge,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { api } from "@/api";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui-bits";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — PromptLens" },
      {
        name: "description",
        content: "Overview of prompts, test sets, evaluations and providers.",
      },
    ],
  }),
  component: Dashboard,
});

const cards = [
  {
    to: "/prompts",
    label: "Prompts",
    icon: FileText,
    desc: "Create and version prompt definitions",
  },
  {
    to: "/test-sets",
    label: "Test Sets",
    icon: FlaskConical,
    desc: "Organize reusable test cases",
  },
  {
    to: "/evals",
    label: "Evaluations",
    icon: Gauge,
    desc: "Score prompt versions against test sets",
  },
  {
    to: "/improve",
    label: "Prompt Optimizer",
    icon: Sparkles,
    desc: "Iteratively improve prompts via judge feedback",
  },
] as const;

function Dashboard() {
  const prompts = useQuery({ queryKey: ["prompts"], queryFn: api.listPrompts });
  const sets = useQuery({ queryKey: ["test-sets"], queryFn: api.listTestSets });
  const providers = useQuery({
    queryKey: ["providers"],
    queryFn: api.listProviders,
  });
  const health = useQuery({
    queryKey: ["health"],
    queryFn: api.health,
    refetchInterval: 15_000,
  });

  return (
    <>
      <PageHeader crumbs={[{ label: "Workspace" }, { label: "Dashboard", highlight: true }]} />
      <div className="p-8 max-w-7xl mx-auto space-y-8">
        <section>
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-2xl font-semibold text-white tracking-tight">
              PromptLens workspace
            </h2>
            <div className="flex items-center gap-2 text-xs">
              {health.isLoading ? (
                <span className="text-zinc-500">Checking API…</span>
              ) : health.isError ? (
                <span className="inline-flex items-center gap-1.5 text-fail">
                  <XCircle className="size-3.5" /> API offline
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-pass">
                  <CheckCircle2 className="size-3.5" /> API online
                </span>
              )}
            </div>
          </div>
          <p className="text-sm text-zinc-500 max-w-2xl">
            Build, version, evaluate, and iteratively improve prompts. Choose a surface to get
            started.
          </p>
        </section>

        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard
            label="Prompts"
            value={prompts.data?.length ?? "—"}
            loading={prompts.isLoading}
          />
          <StatCard label="Test Sets" value={sets.data?.length ?? "—"} loading={sets.isLoading} />
          <StatCard
            label="Providers"
            value={providers.data?.length ?? "—"}
            loading={providers.isLoading}
          />
          <StatCard
            label="Models available"
            value={providers.data ? providers.data.reduce((n, p) => n + p.models.length, 0) : "—"}
            loading={providers.isLoading}
          />
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <Link key={c.to} to={c.to} className="group">
                <Card className="p-6 hover:border-brand/40 hover:bg-base-900 transition-all">
                  <div className="flex items-start justify-between">
                    <div className="size-10 rounded-lg bg-brand/10 border border-brand/20 flex items-center justify-center text-brand">
                      <Icon className="size-5" strokeWidth={1.75} />
                    </div>
                    <ArrowRight className="size-4 text-zinc-600 group-hover:text-brand group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-white">{c.label}</h3>
                  <p className="mt-1 text-sm text-zinc-500">{c.desc}</p>
                </Card>
              </Link>
            );
          })}
        </section>

        <section>
          <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-500 mb-3">
            Supported Providers
          </h3>
          <Card className="p-5">
            {providers.isLoading ? (
              <p className="text-sm text-zinc-500">Loading providers…</p>
            ) : providers.isError ? (
              <p className="text-sm text-fail">Could not reach API. Set VITE_API_BASE_URL.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {providers.data?.map((p) => (
                  <div key={p.name}>
                    <div className="text-sm font-semibold text-white capitalize">{p.name}</div>
                    <ul className="mt-2 space-y-1">
                      {p.models.map((m) => (
                        <li key={m} className="text-xs font-mono text-zinc-400">
                          {m}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </section>
      </div>
    </>
  );
}

function StatCard({
  label,
  value,
  loading,
}: {
  label: string;
  value: number | string;
  loading?: boolean;
}) {
  return (
    <Card className="p-5">
      <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-1">{label}</p>
      <p className="text-2xl font-semibold text-white font-mono">{loading ? "…" : value}</p>
    </Card>
  );
}
