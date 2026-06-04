import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ArrowLeft, GitCompare, Plus } from "lucide-react";
import { api } from "@/api";
import { PageHeader } from "@/components/PageHeader";
import { Button, Card, Label, SectionHeader, Textarea } from "@/components/ui-bits";
import { EmptyState } from "@/components/EmptyState";
import { PromptBlock } from "@/components/PromptBlock";
import { DiffViewer } from "@/components/DiffViewer";
import { ProviderModelSelect } from "@/components/ProviderModelSelect";
import { StatusBadge } from "@/components/StatusBadge";

export const Route = createFileRoute("/prompts/$id")({
  head: () => ({
    meta: [{ title: "Prompt detail — PromptLens" }],
  }),
  component: PromptDetailPage,
});

function PromptDetailPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();

  const prompt = useQuery({
    queryKey: ["prompt", id],
    queryFn: () => api.getPrompt(id),
  });
  const versions = useQuery({
    queryKey: ["prompt", id, "versions"],
    queryFn: () => api.listVersions(id),
  });

  const versionsList = versions.data ?? prompt.data?.versions ?? [];
  const sorted = useMemo(
    () => [...versionsList].sort((a, b) => b.version_number - a.version_number),
    [versionsList],
  );
  const latest = sorted[0];

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = selectedId ? sorted.find((v) => v.id === selectedId) : latest;

  // Compose form
  const [systemPrompt, setSystemPrompt] = useState("");
  const [userTemplate, setUserTemplate] = useState("Answer: {{input}}");
  const [provider, setProvider] = useState("");
  const [model, setModel] = useState("");
  const [diffNote, setDiffNote] = useState("");
  const templateValid = userTemplate.includes("{{input}}");

  const create = useMutation({
    mutationFn: () =>
      api.createVersion(id, {
        system_prompt: systemPrompt,
        user_prompt_template: userTemplate,
        provider,
        model,
        diff_note: diffNote || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["prompt", id] });
      qc.invalidateQueries({ queryKey: ["prompt", id, "versions"] });
      setSystemPrompt("");
      setDiffNote("");
    },
  });

  // Compare
  const [v1, setV1] = useState<number | "">("");
  const [v2, setV2] = useState<number | "">("");
  const compare = useQuery({
    queryKey: ["compare", id, v1, v2],
    queryFn: () => api.compareVersions(id, Number(v1), Number(v2)),
    enabled: v1 !== "" && v2 !== "" && v1 !== v2,
  });

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Prompts" }, { label: prompt.data?.name ?? "…", highlight: true }]}
        badge={latest ? `v${latest.version_number}` : undefined}
        actions={
          <Link to="/prompts">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="size-3.5" /> All prompts
            </Button>
          </Link>
        }
      />
      <div className="p-8 max-w-7xl mx-auto space-y-8">
        {prompt.isLoading ? (
          <Card className="p-6 text-sm text-zinc-500">Loading…</Card>
        ) : prompt.isError ? (
          <Card className="p-6 text-sm text-fail">Could not load prompt.</Card>
        ) : (
          <>
            <SectionHeader
              title={prompt.data!.name}
              description={prompt.data!.description ?? "No description"}
            />

            <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8">
              {/* Left column - versions */}
              <div className="space-y-8 min-w-0">
                {/* Compare bar */}
                {sorted.length >= 2 && (
                  <Card className="p-4">
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="flex items-center gap-2 text-xs text-zinc-400">
                        <GitCompare className="size-4 text-brand" />
                        <span className="font-semibold text-white">Compare versions</span>
                      </div>
                      <select
                        className="bg-base-900 border border-base-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-white"
                        value={v1}
                        onChange={(e) => setV1(e.target.value ? Number(e.target.value) : "")}
                      >
                        <option value="">v1…</option>
                        {sorted.map((v) => (
                          <option key={v.id} value={v.version_number}>
                            v{v.version_number}
                          </option>
                        ))}
                      </select>
                      <span className="text-zinc-600 text-xs">→</span>
                      <select
                        className="bg-base-900 border border-base-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-white"
                        value={v2}
                        onChange={(e) => setV2(e.target.value ? Number(e.target.value) : "")}
                      >
                        <option value="">v2…</option>
                        {sorted.map((v) => (
                          <option key={v.id} value={v.version_number}>
                            v{v.version_number}
                          </option>
                        ))}
                      </select>
                    </div>
                    {v1 !== "" && v2 !== "" && v1 !== v2 && (
                      <div className="mt-4">
                        {compare.isLoading ? (
                          <p className="text-xs text-zinc-500">Loading diff…</p>
                        ) : compare.isError ? (
                          <p className="text-xs text-fail">{(compare.error as Error).message}</p>
                        ) : compare.data ? (
                          <DiffViewer diff={compare.data.diff} />
                        ) : null}
                      </div>
                    )}
                  </Card>
                )}

                {/* Selected version detail */}
                {selected && (
                  <Card className="overflow-hidden">
                    <div className="px-5 py-3 border-b border-base-800 flex items-center justify-between flex-wrap gap-2 bg-base-900/60">
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold text-white font-mono">
                          v{selected.version_number}
                        </span>
                        {selected.id === latest?.id && (
                          <StatusBadge status="selected">Latest</StatusBadge>
                        )}
                        <span className="text-[11px] font-mono text-zinc-500">
                          {selected.provider} · {selected.model}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-zinc-600">
                        {new Date(selected.created_at).toLocaleString()}
                      </span>
                    </div>
                    <div className="p-5 space-y-4">
                      <PromptBlock title="System prompt" content={selected.system_prompt} />
                      <PromptBlock title="User template" content={selected.user_prompt_template} />
                      {selected.diff_from_previous && (
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-2">
                            Diff from previous
                          </p>
                          <DiffViewer diff={selected.diff_from_previous} />
                        </div>
                      )}
                    </div>
                  </Card>
                )}

                {/* Version timeline */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-500 mb-3">
                    Version timeline · {sorted.length} total
                  </h3>
                  {sorted.length === 0 ? (
                    <EmptyState
                      title="No versions yet"
                      description="Create the first version using the form on the right."
                    />
                  ) : (
                    <div className="space-y-2">
                      {sorted.map((v) => {
                        const isSelected = (selectedId ?? latest?.id) === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setSelectedId(v.id)}
                            className={[
                              "w-full text-left p-4 rounded-lg border transition-all",
                              isSelected
                                ? "border-brand/40 bg-brand/5"
                                : "border-base-800 bg-base-900/40 hover:bg-base-900",
                            ].join(" ")}
                          >
                            <div className="flex items-center justify-between gap-3 flex-wrap">
                              <div className="flex items-center gap-3">
                                <span
                                  className={`text-sm font-mono font-bold ${isSelected ? "text-brand" : "text-white"}`}
                                >
                                  v{v.version_number}
                                </span>
                                {v.id === latest?.id && (
                                  <StatusBadge status="selected">Latest</StatusBadge>
                                )}
                                <span className="text-[11px] font-mono text-zinc-500">
                                  {v.provider} · {v.model}
                                </span>
                              </div>
                              <div className="flex items-center gap-3 text-[11px] font-mono">
                                {v.pass_rate != null && (
                                  <span
                                    className={
                                      v.pass_rate >= 0.9
                                        ? "text-pass"
                                        : v.pass_rate >= 0.6
                                          ? "text-warn"
                                          : "text-fail"
                                    }
                                  >
                                    pass {Math.round(v.pass_rate * 100)}%
                                  </span>
                                )}
                                {v.average_accuracy != null && (
                                  <span className="text-zinc-400">
                                    acc {v.average_accuracy.toFixed(2)}
                                  </span>
                                )}
                                <span className="text-zinc-600">
                                  {new Date(v.created_at).toLocaleDateString()}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Right column - create version */}
              <aside className="space-y-4">
                <Card className="p-5 space-y-4 sticky top-20">
                  <div>
                    <h3 className="text-sm font-semibold text-white">New version</h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Builds on top of v{latest?.version_number ?? 0}
                    </p>
                  </div>

                  <div>
                    <Label>System prompt</Label>
                    <Textarea
                      rows={6}
                      value={systemPrompt}
                      onChange={(e) => setSystemPrompt(e.target.value)}
                      placeholder="You are a helpful assistant…"
                    />
                  </div>

                  <div>
                    <Label
                      hint={
                        <span className={templateValid ? "text-pass" : "text-fail"}>
                          {templateValid ? "✓ {{input}}" : "{{input}} required"}
                        </span>
                      }
                    >
                      User template
                    </Label>
                    <Textarea
                      rows={4}
                      value={userTemplate}
                      onChange={(e) => setUserTemplate(e.target.value)}
                      placeholder="Answer: {{input}}"
                    />
                  </div>

                  <ProviderModelSelect
                    label="Provider & model"
                    provider={provider}
                    model={model}
                    onChange={(p, m) => {
                      setProvider(p);
                      setModel(m);
                    }}
                  />

                  <div>
                    <Label hint="optional">Diff note</Label>
                    <Textarea
                      rows={2}
                      value={diffNote}
                      onChange={(e) => setDiffNote(e.target.value)}
                      placeholder="What changed and why"
                    />
                  </div>

                  <Button
                    variant="primary"
                    className="w-full"
                    disabled={
                      !templateValid ||
                      !systemPrompt.trim() ||
                      !provider ||
                      !model ||
                      create.isPending
                    }
                    onClick={() => create.mutate()}
                  >
                    <Plus className="size-4" />
                    {create.isPending ? "Committing…" : "Commit version"}
                  </Button>
                  {create.isError && (
                    <p className="text-xs text-fail font-mono">{(create.error as Error).message}</p>
                  )}
                </Card>
              </aside>
            </div>
          </>
        )}
      </div>
    </>
  );
}
