import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { api } from "@/api";
import { PageHeader } from "@/components/PageHeader";
import { Button, Card, Label, SectionHeader } from "@/components/ui-bits";
import { EmptyState } from "@/components/EmptyState";
import { StatusBadge, type StatusKind } from "@/components/StatusBadge";
import { ProviderModelSelect } from "@/components/ProviderModelSelect";
import { ScoreCard } from "@/components/ScoreCard";
import type { EvalStatus } from "@/types/api.types";

export const Route = createFileRoute("/evals")({
  head: () => ({
    meta: [
      { title: "Evaluations — PromptLens" },
      {
        name: "description",
        content: "Run and inspect prompt evaluations.",
      },
    ],
  }),
  component: EvalPage,
});

const statusKind = (s: EvalStatus): StatusKind => s;

function EvalPage() {
  const qc = useQueryClient();
  const prompts = useQuery({ queryKey: ["prompts"], queryFn: api.listPrompts });
  const testSets = useQuery({
    queryKey: ["test-sets"],
    queryFn: api.listTestSets,
  });

  const [promptId, setPromptId] = useState("");
  const versions = useQuery({
    queryKey: ["prompt", promptId, "versions"],
    queryFn: () => api.listVersions(promptId),
    enabled: !!promptId,
  });

  const [versionId, setVersionId] = useState("");
  const [testSetId, setTestSetId] = useState("");
  const [judgeProvider, setJudgeProvider] = useState("");
  const [judgeModel, setJudgeModel] = useState("");
  const [activeRunId, setActiveRunId] = useState<string | null>(null);

  const start = useMutation({
    mutationFn: () =>
      api.createEval({
        prompt_version_id: versionId,
        test_set_id: testSetId,
        judge_provider: judgeProvider,
        judge_model: judgeModel,
      }),
    onSuccess: (run) => {
      setActiveRunId(run.id);
    },
  });

  const run = useQuery({
    queryKey: ["eval", activeRunId],
    queryFn: () => api.getEval(activeRunId!),
    enabled: !!activeRunId,
    refetchInterval: (q) => {
      const s = q.state.data?.status;
      return s === "pending" || s === "running" ? 2000 : false;
    },
  });

  const results = useQuery({
    queryKey: ["eval", activeRunId, "results"],
    queryFn: () => api.getEvalResults(activeRunId!),
    enabled: !!activeRunId && run.data?.status === "completed",
  });

  const caseIndex = useMemo(() => {
    const map = new Map<string, number>();
    return { map };
  }, []);

  const canRun = versionId && testSetId && judgeProvider && judgeModel;

  return (
    <>
      <PageHeader crumbs={[{ label: "Workspace" }, { label: "Evaluations", highlight: true }]} />
      <div className="p-8 max-w-7xl mx-auto space-y-8">
        <SectionHeader
          title="Evaluations"
          description="Run a prompt version against a test set and score it with an LLM judge."
        />

        <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6">
          {/* Config */}
          <Card className="p-5 space-y-4 h-fit lg:sticky top-20">
            <h3 className="text-sm font-semibold text-white">New eval run</h3>

            <div>
              <Label>Prompt</Label>
              <select
                className="w-full bg-base-900 border border-base-700 rounded-md px-2.5 py-2 text-xs font-medium text-white outline-none focus:border-brand"
                value={promptId}
                onChange={(e) => {
                  setPromptId(e.target.value);
                  setVersionId("");
                }}
              >
                <option value="">Select prompt…</option>
                {prompts.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label>Prompt version</Label>
              <select
                className="w-full bg-base-900 border border-base-700 rounded-md px-2.5 py-2 text-xs font-mono text-white outline-none focus:border-brand disabled:opacity-50"
                value={versionId}
                onChange={(e) => setVersionId(e.target.value)}
                disabled={!promptId || !versions.data}
              >
                <option value="">Select version…</option>
                {versions.data?.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.version_number} · {v.provider}/{v.model}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label>Test set</Label>
              <select
                className="w-full bg-base-900 border border-base-700 rounded-md px-2.5 py-2 text-xs font-medium text-white outline-none focus:border-brand"
                value={testSetId}
                onChange={(e) => setTestSetId(e.target.value)}
              >
                <option value="">Select test set…</option>
                {testSets.data?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <ProviderModelSelect
              label="Judge provider & model"
              provider={judgeProvider}
              model={judgeModel}
              onChange={(p, m) => {
                setJudgeProvider(p);
                setJudgeModel(m);
              }}
            />

            <Button
              variant="primary"
              className="w-full"
              disabled={!canRun || start.isPending}
              onClick={() => start.mutate()}
            >
              <Play className="size-4" />
              {start.isPending ? "Starting…" : "Run evaluation"}
            </Button>
            {start.isError && (
              <p className="text-xs text-fail font-mono">{(start.error as Error).message}</p>
            )}
          </Card>

          {/* Results */}
          <div className="space-y-6 min-w-0">
            {!activeRunId ? (
              <EmptyState
                title="No active run"
                description="Configure and start an evaluation on the left."
              />
            ) : (
              <>
                <Card className="p-5">
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                          Run ID
                        </span>
                        <span className="text-xs font-mono text-zinc-300">{activeRunId}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {run.data && (
                          <StatusBadge status={statusKind(run.data.status)} dot>
                            {run.data.status}
                          </StatusBadge>
                        )}
                        {run.data?.completed_at && (
                          <span className="text-[11px] font-mono text-zinc-500">
                            completed {new Date(run.data.completed_at).toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        qc.invalidateQueries({
                          queryKey: ["eval", activeRunId],
                        });
                        qc.invalidateQueries({
                          queryKey: ["eval", activeRunId, "results"],
                        });
                      }}
                    >
                      <RefreshCw className="size-3.5" /> Refresh
                    </Button>
                  </div>
                </Card>

                {run.data && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <ScoreCard
                      label="Pass rate"
                      value={
                        run.data.summary.pass_rate != null
                          ? Math.round(run.data.summary.pass_rate * 100)
                          : null
                      }
                      unit="%"
                      bar={
                        run.data.summary.pass_rate != null ? run.data.summary.pass_rate * 100 : null
                      }
                      tone={
                        run.data.summary.pass_rate != null && run.data.summary.pass_rate >= 0.8
                          ? "pass"
                          : run.data.summary.pass_rate != null
                            ? "fail"
                            : "default"
                      }
                      hint={`${run.data.summary.passed_results}/${run.data.summary.total_results} passed`}
                    />
                    <ScoreCard
                      label="Accuracy"
                      value={run.data.summary.average_accuracy}
                      tone="brand"
                    />
                    <ScoreCard
                      label="Relevance"
                      value={run.data.summary.average_relevance}
                      tone="brand"
                    />
                    <ScoreCard
                      label="Instruction following"
                      value={run.data.summary.average_instruction_following}
                      tone="brand"
                    />
                  </div>
                )}

                {run.data?.status === "completed" && (
                  <Card className="overflow-hidden">
                    <div className="px-5 py-3 border-b border-base-800 bg-base-900/60">
                      <h3 className="text-sm font-semibold text-white">
                        Results · {results.data?.length ?? 0}
                      </h3>
                    </div>
                    {results.isLoading ? (
                      <p className="p-5 text-sm text-zinc-500">Loading results…</p>
                    ) : !results.data || results.data.length === 0 ? (
                      <p className="p-5 text-sm text-zinc-500 italic">No results yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead className="bg-base-900/40 text-zinc-500">
                            <tr className="text-left">
                              <th className="px-4 py-2 font-bold uppercase tracking-wider text-[10px]">
                                #
                              </th>
                              <th className="px-4 py-2 font-bold uppercase tracking-wider text-[10px]">
                                Case
                              </th>
                              <th className="px-4 py-2 font-bold uppercase tracking-wider text-[10px]">
                                Output
                              </th>
                              <th className="px-4 py-2 font-bold uppercase tracking-wider text-[10px] text-right">
                                Acc
                              </th>
                              <th className="px-4 py-2 font-bold uppercase tracking-wider text-[10px] text-right">
                                Rel
                              </th>
                              <th className="px-4 py-2 font-bold uppercase tracking-wider text-[10px] text-right">
                                IF
                              </th>
                              <th className="px-4 py-2 font-bold uppercase tracking-wider text-[10px] text-right">
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-base-800">
                            {results.data.map((r, i) => {
                              if (!caseIndex.map.has(r.test_case_id))
                                caseIndex.map.set(r.test_case_id, i + 1);
                              return (
                                <tr
                                  key={r.id}
                                  className={
                                    r.passed
                                      ? "hover:bg-white/5"
                                      : "bg-fail/[0.04] hover:bg-fail/10"
                                  }
                                >
                                  <td className="px-4 py-3 font-mono text-zinc-500">{i + 1}</td>
                                  <td className="px-4 py-3 font-mono text-zinc-500">
                                    {r.test_case_id.slice(0, 8)}
                                  </td>
                                  <td className="px-4 py-3 max-w-md">
                                    <div className="font-mono text-zinc-300 line-clamp-2">
                                      {r.actual_output}
                                    </div>
                                    {r.judge_reasoning && (
                                      <div className="text-zinc-500 italic text-[11px] mt-1 line-clamp-2">
                                        {r.judge_reasoning}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-right text-zinc-300">
                                    {r.accuracy_score ?? "—"}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-right text-zinc-300">
                                    {r.relevance_score ?? "—"}
                                  </td>
                                  <td className="px-4 py-3 font-mono text-right text-zinc-300">
                                    {r.instruction_following_score ?? "—"}
                                  </td>
                                  <td className="px-4 py-3 text-right">
                                    <StatusBadge status={r.passed ? "passed" : "failed"}>
                                      {r.passed ? "pass" : "fail"}
                                    </StatusBadge>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </Card>
                )}

                {run.data?.status === "failed" && (
                  <Card className="p-5 border-fail/40 bg-fail/5">
                    <p className="text-sm text-fail">
                      This run failed. Check the backend worker logs.
                    </p>
                  </Card>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
