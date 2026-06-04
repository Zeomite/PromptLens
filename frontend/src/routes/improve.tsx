import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Plus, Save, Sparkles } from "lucide-react";
import { api } from "@/api";
import { PageHeader } from "@/components/PageHeader";
import { Button, Card, Input, Label, SectionHeader, Textarea } from "@/components/ui-bits";
import { EmptyState } from "@/components/EmptyState";
import { StatusBadge } from "@/components/StatusBadge";
import { ProviderModelSelect } from "@/components/ProviderModelSelect";
import { PromptBlock } from "@/components/PromptBlock";
import { ScoreCard } from "@/components/ScoreCard";
import type { ImprovePromptProgressEvent } from "@/types/api.types";

type PromptSource = "existing" | "new" | "custom";

export const Route = createFileRoute("/improve")({
  head: () => ({
    meta: [
      { title: "Prompt Optimizer — PromptLens" },
      {
        name: "description",
        content: "Iteratively improve a prompt using LLM-graded feedback over a test set.",
      },
    ],
  }),
  component: ImprovePage,
});

function ImprovePage() {
  const qc = useQueryClient();
  const testSets = useQuery({
    queryKey: ["test-sets"],
    queryFn: api.listTestSets,
  });
  const prompts = useQuery({
    queryKey: ["prompts"],
    queryFn: api.listPrompts,
  });

  const [promptSource, setPromptSource] = useState<PromptSource>("custom");
  const [selectedPromptId, setSelectedPromptId] = useState("");
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [loadedVersionId, setLoadedVersionId] = useState("");
  const [newPromptName, setNewPromptName] = useState("");
  const [newPromptDescription, setNewPromptDescription] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [userTemplate, setUserTemplate] = useState("Answer: {{input}}");
  const [testSetId, setTestSetId] = useState("");
  const [genProvider, setGenProvider] = useState("");
  const [genModel, setGenModel] = useState("");
  const [judgeProvider, setJudgeProvider] = useState("");
  const [judgeModel, setJudgeModel] = useState("");
  const [maxIterations, setMaxIterations] = useState(3);
  const [saveDiffNote, setSaveDiffNote] = useState("Optimized via Prompt Optimizer");
  const [progressEvents, setProgressEvents] = useState<ImprovePromptProgressEvent[]>([]);

  const promptDetail = useQuery({
    queryKey: ["prompt", selectedPromptId],
    queryFn: () => api.getPrompt(selectedPromptId),
    enabled: !!selectedPromptId,
  });

  const cases = useQuery({
    queryKey: ["test-cases", testSetId],
    queryFn: () => api.listTestCases(testSetId),
    enabled: !!testSetId,
  });
  const selectedSet = testSets.data?.find((s) => s.id === testSetId);
  const templateValid = userTemplate.includes("{{input}}");
  const versionOptions = useMemo(
    () =>
      [...(promptDetail.data?.versions ?? [])].sort((a, b) => b.version_number - a.version_number),
    [promptDetail.data?.versions],
  );
  const selectedVersion = versionOptions.find((version) => version.id === selectedVersionId);
  const saveTargetPromptId = selectedPromptId || "";

  useEffect(() => {
    if (promptSource !== "existing" || selectedVersionId || versionOptions.length === 0) return;
    setSelectedVersionId(versionOptions[0].id);
  }, [promptSource, selectedVersionId, versionOptions]);

  useEffect(() => {
    if (promptSource !== "existing" || !selectedVersion) return;
    if (selectedVersion.id === loadedVersionId) return;

    setSystemPrompt(selectedVersion.system_prompt);
    setUserTemplate(selectedVersion.user_prompt_template);
    setLoadedVersionId(selectedVersion.id);

    if (!genProvider && !genModel) {
      setGenProvider(selectedVersion.provider);
      setGenModel(selectedVersion.model);
    }
  }, [promptSource, selectedVersion, loadedVersionId, genProvider, genModel]);

  const createBasePrompt = useMutation({
    mutationFn: async () => {
      const prompt = await api.createPrompt({
        name: newPromptName.trim(),
        description: newPromptDescription.trim() || undefined,
      });
      const version = await api.createVersion(prompt.id, {
        system_prompt: systemPrompt,
        user_prompt_template: userTemplate,
        provider: genProvider,
        model: genModel,
        diff_note: "Initial version from Prompt Optimizer",
      });

      return { prompt, version };
    },
    onSuccess: ({ prompt, version }) => {
      qc.invalidateQueries({ queryKey: ["prompts"] });
      qc.invalidateQueries({ queryKey: ["prompt", prompt.id] });
      qc.invalidateQueries({ queryKey: ["prompt", prompt.id, "versions"] });
      setSelectedPromptId(prompt.id);
      setSelectedVersionId(version.id);
      setPromptSource("existing");
      setNewPromptName("");
      setNewPromptDescription("");
    },
  });

  const saveFinalVersion = useMutation({
    mutationFn: () => {
      if (!run.data) {
        throw new Error("No optimizer result to save");
      }
      if (!saveTargetPromptId) {
        throw new Error("Select or create a prompt before saving the final prompt");
      }

      return api.createVersion(saveTargetPromptId, {
        system_prompt: run.data.final_prompt.system_prompt,
        user_prompt_template: run.data.final_prompt.user_prompt_template,
        provider: genProvider,
        model: genModel,
        diff_note: saveDiffNote.trim() || "Optimized via Prompt Optimizer",
      });
    },
    onSuccess: (version) => {
      qc.invalidateQueries({ queryKey: ["prompts"] });
      qc.invalidateQueries({ queryKey: ["prompt", version.prompt_id] });
      qc.invalidateQueries({ queryKey: ["prompt", version.prompt_id, "versions"] });
      setSelectedPromptId(version.prompt_id);
      setSelectedVersionId(version.id);
      setPromptSource("existing");
    },
  });

  const run = useMutation({
    mutationFn: () =>
      api.improvePromptStream(
        {
          system_prompt: systemPrompt,
          user_prompt_template: userTemplate,
          test_set_id: testSetId,
          generator_provider: genProvider,
          generator_model: genModel,
          judge_provider: judgeProvider,
          judge_model: judgeModel,
          max_iterations: maxIterations,
        },
        (event) => setProgressEvents((events) => [...events, event]),
      ),
  });

  const canRun =
    systemPrompt.trim() &&
    templateValid &&
    testSetId &&
    genProvider &&
    genModel &&
    judgeProvider &&
    judgeModel &&
    (cases.data?.length ?? 0) > 0;
  const canCreateBasePrompt =
    promptSource === "new" &&
    Boolean(newPromptName.trim()) &&
    Boolean(systemPrompt.trim()) &&
    templateValid &&
    Boolean(genProvider) &&
    Boolean(genModel);

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Workspace" }, { label: "Prompt Optimizer", highlight: true }]}
      />
      <div className="p-8 max-w-7xl mx-auto space-y-8">
        <SectionHeader
          title="Prompt Optimizer"
          description="The optimizer runs your prompt against an existing test set, asks a judge to score outputs, and proposes generalized improvements. It does not memorize test cases."
        />

        <div className="grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-6">
          {/* Config */}
          <Card className="p-5 space-y-4 h-fit lg:sticky top-20">
            <PromptSourcePicker
              source={promptSource}
              onChange={(source) => {
                setPromptSource(source);
                if (source !== "existing") {
                  setSelectedPromptId("");
                  setSelectedVersionId("");
                  setLoadedVersionId("");
                }
              }}
            />

            {promptSource === "existing" && (
              <div className="space-y-3 rounded-lg border border-base-800 bg-base-950/50 p-3">
                <div>
                  <Label>Prompt</Label>
                  <select
                    className="w-full bg-base-900 border border-base-700 rounded-md px-2.5 py-2 text-xs font-medium text-white outline-none focus:border-brand"
                    value={selectedPromptId}
                    onChange={(event) => {
                      setSelectedPromptId(event.target.value);
                      setSelectedVersionId("");
                      setLoadedVersionId("");
                    }}
                  >
                    <option value="">Select prompt…</option>
                    {prompts.data?.map((prompt) => (
                      <option key={prompt.id} value={prompt.id}>
                        {prompt.name}
                        {prompt.latest_version_number
                          ? ` · latest v${prompt.latest_version_number}`
                          : " · no versions"}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <Label>Version</Label>
                  <select
                    className="w-full bg-base-900 border border-base-700 rounded-md px-2.5 py-2 text-xs font-mono text-white outline-none focus:border-brand disabled:opacity-50"
                    value={selectedVersionId}
                    onChange={(event) => setSelectedVersionId(event.target.value)}
                    disabled={
                      !selectedPromptId || promptDetail.isLoading || versionOptions.length === 0
                    }
                  >
                    <option value="">Select version…</option>
                    {versionOptions.map((version) => (
                      <option key={version.id} value={version.id}>
                        v{version.version_number} · {version.provider} · {version.model}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedPromptId && !promptDetail.isLoading && versionOptions.length === 0 && (
                  <p className="text-xs text-warn">
                    This prompt has no versions. Use “Create new prompt” or open the prompt detail
                    page to add one.
                  </p>
                )}
                {selectedVersion && (
                  <p className="text-[11px] text-zinc-500">
                    Loaded v{selectedVersion.version_number}. You can edit the text below before
                    running the optimizer.
                  </p>
                )}
              </div>
            )}

            {promptSource === "new" && (
              <div className="space-y-3 rounded-lg border border-brand/20 bg-brand/5 p-3">
                <div>
                  <Label>New prompt name</Label>
                  <Input
                    value={newPromptName}
                    onChange={(event) => setNewPromptName(event.target.value)}
                    placeholder="Support classifier"
                  />
                </div>
                <div>
                  <Label hint="optional">Description</Label>
                  <Textarea
                    rows={2}
                    value={newPromptDescription}
                    onChange={(event) => setNewPromptDescription(event.target.value)}
                    placeholder="What this prompt is responsible for"
                  />
                </div>
                <p className="text-[11px] text-zinc-500">
                  Fill the base prompt below, choose a generator provider/model, then save it as
                  version 1 before or after running the optimizer.
                </p>
              </div>
            )}

            <div>
              <Label
                hint={
                  <span className={templateValid ? "text-pass" : "text-fail"}>
                    {templateValid ? "✓ {{input}}" : "{{input}} required"}
                  </span>
                }
              >
                Base system prompt
              </Label>
              <Textarea
                rows={5}
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder="You are an expert…"
              />
            </div>
            <div>
              <Label>User template</Label>
              <Textarea
                rows={3}
                value={userTemplate}
                onChange={(e) => setUserTemplate(e.target.value)}
              />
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
              {selectedSet && (
                <div className="mt-2 p-2.5 rounded-md border border-brand/30 bg-brand/5 flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <StatusBadge status="selected" />
                    <span className="text-xs font-semibold text-white truncate">
                      {selectedSet.name}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-brand">
                    {cases.data?.length ?? "…"} cases
                  </span>
                </div>
              )}
            </div>

            <ProviderModelSelect
              label="Generator (improves the prompt)"
              provider={genProvider}
              model={genModel}
              onChange={(p, m) => {
                setGenProvider(p);
                setGenModel(m);
              }}
            />
            <ProviderModelSelect
              label="Judge (scores outputs)"
              provider={judgeProvider}
              model={judgeModel}
              onChange={(p, m) => {
                setJudgeProvider(p);
                setJudgeModel(m);
              }}
            />

            <div>
              <Label>Max iterations</Label>
              <Input
                type="number"
                min={1}
                max={10}
                value={maxIterations}
                onChange={(e) =>
                  setMaxIterations(Math.max(1, Math.min(10, Number(e.target.value) || 1)))
                }
              />
            </div>

            {promptSource === "new" && (
              <Button
                variant="secondary"
                className="w-full"
                disabled={!canCreateBasePrompt || createBasePrompt.isPending}
                onClick={() => createBasePrompt.mutate()}
              >
                <Plus className="size-4" />
                {createBasePrompt.isPending ? "Creating…" : "Create prompt + v1"}
              </Button>
            )}
            {createBasePrompt.isError && (
              <p className="text-xs text-fail font-mono">
                {(createBasePrompt.error as Error).message}
              </p>
            )}

            <Button
              variant="primary"
              className="w-full"
              disabled={!canRun || run.isPending}
              onClick={() => {
                setProgressEvents([]);
                run.mutate();
              }}
            >
              <Sparkles className="size-4" />
              {run.isPending ? "Optimizing…" : "Run improvement loop"}
            </Button>
            {run.isError && (
              <p className="text-xs text-fail font-mono">{(run.error as Error).message}</p>
            )}
          </Card>

          {/* Preview + results */}
          <div className="space-y-6 min-w-0">
            {/* Preview cases */}
            {testSetId && (
              <Card className="overflow-hidden">
                <div className="px-5 py-3 border-b border-base-800 bg-base-900/60 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      Cases to optimize against
                    </span>
                    {selectedSet && (
                      <span className="text-sm font-semibold text-white">{selectedSet.name}</span>
                    )}
                  </div>
                  <span className="text-xs font-mono text-zinc-500">
                    {cases.data?.length ?? 0} cases
                  </span>
                </div>
                {cases.isLoading ? (
                  <p className="p-5 text-sm text-zinc-500">Loading cases…</p>
                ) : !cases.data || cases.data.length === 0 ? (
                  <p className="p-5 text-sm text-fail italic">
                    This test set has no cases. Add some on the Test Sets page.
                  </p>
                ) : (
                  <ul className="divide-y divide-base-800 max-h-72 overflow-y-auto">
                    {cases.data.map((c, i) => (
                      <li key={c.id} className="p-4 text-xs">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-[10px] font-bold font-mono px-1.5 py-0.5 rounded bg-base-800 text-zinc-300">
                            #{i + 1}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-600">
                            {c.id.slice(0, 8)}
                          </span>
                        </div>
                        <div className="font-mono text-zinc-300 line-clamp-2">
                          <span className="text-brand">in:</span> {c.input}
                        </div>
                        <div className="font-mono text-zinc-400 line-clamp-2 mt-0.5">
                          <span className="text-pass">exp:</span> {c.expected_output}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}

            {/* Results */}
            {!run.data && !run.isPending ? (
              <EmptyState
                title="No improvement run yet"
                description="The optimizer generalizes failure patterns and proposes improvements — it does not paste test answers into your prompt."
              />
            ) : run.isPending ? (
              <div className="space-y-4">
                <Card className="p-6">
                  <div className="flex items-center gap-3">
                    <div className="size-2 bg-brand rounded-full animate-pulse" />
                    <div>
                      <p className="text-sm text-zinc-300">
                        Running improvement loop… streaming progress as each prompt and output
                        completes.
                      </p>
                      <p className="text-[11px] text-zinc-500 mt-1">
                        Completed events: {progressEvents.length}
                      </p>
                    </div>
                  </div>
                </Card>
                {progressEvents.length > 0 && (
                  <ProgressTimeline events={progressEvents} title="Live progress" />
                )}
              </div>
            ) : run.data ? (
              <>
                <Card className="p-5">
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-3">
                      <StatusBadge
                        status={
                          run.data.status === "passed"
                            ? "passed"
                            : run.data.status === "failed"
                              ? "failed"
                              : "max_iterations"
                        }
                        dot
                      >
                        {run.data.status === "passed"
                          ? "All passed"
                          : run.data.status === "failed"
                            ? "Failed"
                            : "Max iterations reached"}
                      </StatusBadge>
                      <span className="text-xs text-zinc-500">
                        {run.data.iterations.length} iteration
                        {run.data.iterations.length === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>
                  {run.data.failure_reason && (
                    <p className="mt-3 text-xs text-fail font-mono">{run.data.failure_reason}</p>
                  )}
                </Card>

                {progressEvents.length > 0 && (
                  <ProgressTimeline events={progressEvents} title="Run progress" />
                )}

                <Card className="p-5">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div>
                      <h3 className="text-sm font-semibold text-white">Token optimization</h3>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        Compression uses the original prompt as intent context and is accepted only
                        if the compressed prompt still passes.
                      </p>
                    </div>
                    <StatusBadge
                      status={
                        run.data.token_optimization.accepted
                          ? "passed"
                          : run.data.token_optimization.compression_attempted
                            ? "failed"
                            : "pending"
                      }
                      dot
                    >
                      {run.data.token_optimization.accepted
                        ? "compressed"
                        : run.data.token_optimization.compression_attempted
                          ? "kept passing prompt"
                          : "not attempted"}
                    </StatusBadge>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
                    <ScoreCard
                      label="Original est. tokens"
                      value={run.data.token_optimization.original.total_tokens}
                    />
                    <ScoreCard
                      label="Final est. tokens"
                      value={run.data.token_optimization.final.total_tokens}
                    />
                    <ScoreCard
                      label="Tokens saved"
                      value={run.data.token_optimization.tokens_saved}
                    />
                    <ScoreCard
                      label="Reduction"
                      value={`${run.data.token_optimization.percent_saved}%`}
                    />
                  </div>
                  {run.data.compression_attempt && (
                    <p className="text-[11px] text-zinc-500 mt-3">
                      Compression validation:{" "}
                      {run.data.compression_attempt.passed
                        ? "all cases passed"
                        : "failed validation, so the last passing prompt was kept"}
                      .
                    </p>
                  )}
                </Card>

                {/* Final prompt */}
                <Card className="overflow-hidden">
                  <div className="px-5 py-3 border-b border-base-800 bg-base-900/60">
                    <h3 className="text-sm font-semibold text-white">Final prompt</h3>
                    <p className="text-[11px] text-zinc-500">The main artifact of this run.</p>
                  </div>
                  <div className="p-5 space-y-4">
                    <PromptBlock
                      title="Final system prompt"
                      content={run.data.final_prompt.system_prompt}
                    />
                    <PromptBlock
                      title="Final user template"
                      content={run.data.final_prompt.user_prompt_template}
                    />
                    <div className="rounded-lg border border-base-800 bg-base-950/60 p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                            Save to versions
                          </h4>
                          <p className="text-xs text-zinc-500 mt-1">
                            {saveTargetPromptId
                              ? "Commit this optimized prompt as a new immutable version."
                              : "Select an existing prompt or create one before saving."}
                          </p>
                        </div>
                        {saveTargetPromptId && (
                          <StatusBadge status="selected">target ready</StatusBadge>
                        )}
                      </div>
                      <div>
                        <Label hint="optional">Diff note</Label>
                        <Input
                          value={saveDiffNote}
                          onChange={(event) => setSaveDiffNote(event.target.value)}
                        />
                      </div>
                      <Button
                        variant="secondary"
                        disabled={!saveTargetPromptId || saveFinalVersion.isPending}
                        onClick={() => saveFinalVersion.mutate()}
                      >
                        <Save className="size-4" />
                        {saveFinalVersion.isPending ? "Saving…" : "Save final as new version"}
                      </Button>
                      {saveFinalVersion.isError && (
                        <p className="text-xs text-fail font-mono">
                          {(saveFinalVersion.error as Error).message}
                        </p>
                      )}
                      {saveFinalVersion.isSuccess && (
                        <p className="text-xs text-pass">
                          Saved as v{saveFinalVersion.data.version_number}.
                        </p>
                      )}
                    </div>
                  </div>
                </Card>

                {/* Iterations timeline */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-500 mb-3">
                    Lab notebook · iterations
                  </h3>
                  <div className="space-y-4">
                    {run.data.iterations.map((it, idx) => {
                      const failed = it.case_results.filter((r) => !r.judgment.passed).length;
                      return (
                        <div
                          key={it.iteration}
                          className="relative pl-8 before:absolute before:left-3 before:top-4 before:bottom-0 before:w-px before:bg-base-800"
                        >
                          <div
                            className={`absolute left-1 top-2 size-4 rounded-full border-2 ${it.passed ? "border-pass" : "border-fail"} bg-base-950 flex items-center justify-center`}
                          >
                            <div
                              className={`size-1.5 rounded-full ${it.passed ? "bg-pass" : "bg-fail"}`}
                            />
                          </div>
                          <Card className={`p-5 ${idx > 0 && !it.passed ? "" : ""}`}>
                            <div className="flex items-start justify-between flex-wrap gap-3 mb-4">
                              <div>
                                <h4 className="text-sm font-bold text-white">
                                  Iteration #{it.iteration}
                                </h4>
                                <p className="text-xs text-zinc-500 mt-0.5">
                                  {it.passed
                                    ? "All cases passed"
                                    : `${failed} failure${failed === 1 ? "" : "s"} of ${it.case_results.length}`}
                                </p>
                              </div>
                              <div className="flex items-center gap-3">
                                <StatusBadge status={it.passed ? "passed" : "failed"} dot />
                                <StatusBadge status={it.accepted ? "completed" : "failed"}>
                                  {it.accepted ? "accepted" : "rejected"}
                                </StatusBadge>
                              </div>
                            </div>

                            {it.acceptance_reason && (
                              <div
                                className={[
                                  "p-4 rounded-lg border mb-4",
                                  it.accepted
                                    ? "bg-pass/5 border-pass/20"
                                    : "bg-warn/5 border-warn/30",
                                ].join(" ")}
                              >
                                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-2">
                                  Acceptance gate
                                </p>
                                <p className="text-xs text-zinc-300 whitespace-pre-wrap">
                                  {it.acceptance_reason}
                                </p>
                                {it.regressed_case_numbers.length > 0 && (
                                  <p className="text-xs text-warn mt-2">
                                    Regressed cases: #{it.regressed_case_numbers.join(", #")}
                                  </p>
                                )}
                              </div>
                            )}

                            <div className="grid grid-cols-3 gap-3 mb-4">
                              <ScoreCard label="Accuracy" value={it.average_scores.accuracy} />
                              <ScoreCard label="Relevance" value={it.average_scores.relevance} />
                              <ScoreCard
                                label="Instr. follow"
                                value={it.average_scores.instruction_following}
                              />
                            </div>

                            {it.improvement_reasoning && (
                              <div className="p-4 rounded-lg bg-base-950 border border-base-800 mb-4">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-2">
                                  Improvement reasoning
                                </p>
                                <p className="text-xs text-zinc-300 whitespace-pre-wrap">
                                  {it.improvement_reasoning}
                                </p>
                              </div>
                            )}

                            <details className="group">
                              <summary className="cursor-pointer text-[11px] font-bold uppercase tracking-wider text-zinc-500 hover:text-brand select-none">
                                Prompt used in this iteration
                              </summary>
                              <div className="mt-3 space-y-3">
                                <PromptBlock
                                  title="System prompt"
                                  content={it.prompt.system_prompt}
                                />
                                <PromptBlock
                                  title="User template"
                                  content={it.prompt.user_prompt_template}
                                />
                              </div>
                            </details>

                            <details className="mt-3">
                              <summary className="cursor-pointer text-[11px] font-bold uppercase tracking-wider text-zinc-500 hover:text-brand select-none">
                                Per-case results ({it.case_results.length})
                              </summary>
                              <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                                {it.case_results.map((r) => (
                                  <div
                                    key={r.test_case_id ?? r.case_number}
                                    className={[
                                      "p-3 rounded-lg border text-xs",
                                      r.judgment.passed
                                        ? "border-base-800 bg-base-900"
                                        : "border-fail/30 bg-fail/5",
                                    ].join(" ")}
                                  >
                                    <div className="flex items-center justify-between gap-2 mb-2">
                                      <div className="flex items-center gap-2">
                                        <span className="text-[10px] font-bold font-mono px-1.5 py-0.5 rounded bg-base-800 text-zinc-300">
                                          #{r.case_number}
                                        </span>
                                        <span className="text-[10px] font-mono text-zinc-600">
                                          {r.test_case_id?.slice(0, 8) ?? "local"}
                                        </span>
                                      </div>
                                      <StatusBadge status={r.judgment.passed ? "passed" : "failed"}>
                                        {r.judgment.passed ? "pass" : "fail"}
                                      </StatusBadge>
                                    </div>
                                    <p className="font-mono text-zinc-300 line-clamp-2">
                                      <span className="text-brand">in:</span> {r.input}
                                    </p>
                                    <p className="font-mono text-zinc-400 line-clamp-2 mt-0.5">
                                      <span className="text-pass">exp:</span> {r.expected_output}
                                    </p>
                                    <p className="font-mono text-zinc-300 line-clamp-2 mt-0.5">
                                      <span className="text-warn">got:</span> {r.actual_output}
                                    </p>
                                    {r.judgment.success ? (
                                      <p className="text-zinc-500 italic mt-1.5 text-[11px]">
                                        {r.judgment.scores.reasoning}
                                      </p>
                                    ) : (
                                      <p className="text-fail italic mt-1.5 text-[11px]">
                                        Judge parse error: {r.judgment.parseError}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </details>
                          </Card>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}

function PromptSourcePicker({
  source,
  onChange,
}: {
  source: PromptSource;
  onChange: (source: PromptSource) => void;
}) {
  const options: Array<{
    value: PromptSource;
    label: string;
    description: string;
  }> = [
    {
      value: "existing",
      label: "Use existing",
      description: "Load a prompt version and optimize from it.",
    },
    {
      value: "new",
      label: "Create new",
      description: "Create a prompt container and first version here.",
    },
    {
      value: "custom",
      label: "Custom",
      description: "Paste an unsaved prompt for quick experiments.",
    },
  ];

  return (
    <div className="space-y-2">
      <Label>Prompt source</Label>
      <div className="grid grid-cols-3 gap-2">
        {options.map((option) => {
          const selected = source === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              className={[
                "rounded-lg border p-2 text-left transition-colors",
                selected
                  ? "border-brand/50 bg-brand/10 text-white"
                  : "border-base-800 bg-base-950/50 text-zinc-400 hover:border-base-700 hover:text-white",
              ].join(" ")}
            >
              <span className="block text-xs font-semibold">{option.label}</span>
              <span className="mt-1 block text-[10px] leading-snug text-zinc-500">
                {option.description}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ProgressTimeline({
  events,
  title,
}: {
  events: ImprovePromptProgressEvent[];
  title: string;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="px-5 py-3 border-b border-base-800 bg-base-900/60 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <span className="text-xs font-mono text-zinc-500">{events.length} events</span>
      </div>
      <div className="divide-y divide-base-800 max-h-[70vh] overflow-y-auto">
        {events.map((event, index) => (
          <ProgressEventCard key={`${event.type}-${index}`} event={event} />
        ))}
      </div>
    </Card>
  );
}

function ProgressEventCard({ event }: { event: ImprovePromptProgressEvent }) {
  if (event.type === "iteration_started") {
    return (
      <div className="p-5">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-bold text-white">Iteration #{event.iteration} started</h4>
          <StatusBadge status="running" dot />
        </div>
        <PromptBlock title="Prompt being tested" content={event.prompt.system_prompt} />
        <div className="mt-3">
          <PromptBlock title="User template" content={event.prompt.user_prompt_template} />
        </div>
      </div>
    );
  }

  if (event.type === "iteration_completed") {
    const failed = event.iteration.case_results.filter((result) => !result.judgment.passed).length;
    return (
      <div className="p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h4 className="text-sm font-bold text-white">
              Iteration #{event.iteration.iteration} completed
            </h4>
            <p className="text-xs text-zinc-500">
              {event.iteration.passed
                ? "All cases passed"
                : `${failed} failed of ${event.iteration.case_results.length}`}
            </p>
          </div>
          <StatusBadge status={event.iteration.passed ? "passed" : "failed"} dot />
        </div>
        {event.iteration.acceptance_reason && (
          <div
            className={[
              "p-3 rounded-lg border text-xs mb-3",
              event.iteration.accepted ? "border-pass/20 bg-pass/5" : "border-warn/30 bg-warn/5",
            ].join(" ")}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="font-bold uppercase tracking-wider text-[10px] text-zinc-500">
                Acceptance gate
              </span>
              <StatusBadge status={event.iteration.accepted ? "completed" : "failed"}>
                {event.iteration.accepted ? "accepted" : "rejected"}
              </StatusBadge>
            </div>
            <p className="text-zinc-300 mt-2">{event.iteration.acceptance_reason}</p>
            {event.iteration.regressed_case_numbers.length > 0 && (
              <p className="text-warn mt-2">
                Regressed cases: #{event.iteration.regressed_case_numbers.join(", #")}
              </p>
            )}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {event.iteration.case_results.map((result) => (
            <div
              key={result.test_case_id ?? result.case_number}
              className={[
                "p-3 rounded-lg border text-xs",
                result.judgment.passed ? "border-base-800 bg-base-900" : "border-fail/30 bg-fail/5",
              ].join(" ")}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono font-bold text-zinc-300">
                  Case #{result.case_number}
                </span>
                <StatusBadge status={result.judgment.passed ? "passed" : "failed"}>
                  {result.judgment.passed ? "pass" : "fail"}
                </StatusBadge>
              </div>
              <p className="font-mono text-zinc-300 whitespace-pre-wrap">
                <span className="text-brand">input:</span> {result.input}
              </p>
              <p className="font-mono text-zinc-400 whitespace-pre-wrap mt-2">
                <span className="text-pass">expected:</span> {result.expected_output}
              </p>
              <p className="font-mono text-zinc-300 whitespace-pre-wrap mt-2">
                <span className="text-warn">output:</span> {result.actual_output}
              </p>
              {result.judgment.success ? (
                <p className="text-zinc-500 italic mt-2">{result.judgment.scores.reasoning}</p>
              ) : (
                <p className="text-fail italic mt-2">
                  Judge parse error: {result.judgment.parseError}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (event.type === "prompt_improved") {
    return (
      <div className="p-5">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-bold text-white">
            New prompt generated after iteration #{event.iteration}
          </h4>
          <StatusBadge status="completed" dot />
        </div>
        <p className="text-xs text-zinc-400 mb-3">{event.reasoning}</p>
        <PromptBlock title="Improved system prompt" content={event.prompt.system_prompt} />
        <div className="mt-3">
          <PromptBlock title="Improved user template" content={event.prompt.user_prompt_template} />
        </div>
      </div>
    );
  }

  if (event.type === "optimizer_json_retry") {
    return (
      <div className="p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h4 className="text-sm font-bold text-white">
              Optimizer JSON repair after iteration #{event.iteration}
            </h4>
            <p className="text-xs text-zinc-500">
              Attempt {event.attempt} of {event.max_attempts} returned invalid JSON. Sending the
              parse error back to the optimizer.
            </p>
          </div>
          <StatusBadge status="running" dot>
            retrying
          </StatusBadge>
        </div>
        <div className="p-3 rounded-lg border border-warn/30 bg-warn/5 text-xs">
          <p className="font-mono text-warn whitespace-pre-wrap">{event.parse_error}</p>
        </div>
        <details className="mt-3">
          <summary className="cursor-pointer text-[11px] font-bold uppercase tracking-wider text-zinc-500 hover:text-brand select-none">
            Invalid optimizer response preview
          </summary>
          <pre className="mt-3 p-3 rounded-lg bg-base-950 border border-base-800 text-[11px] text-zinc-400 whitespace-pre-wrap overflow-x-auto">
            {event.raw_response_preview}
          </pre>
        </details>
      </div>
    );
  }

  if (event.type === "compression_started") {
    return (
      <div className="p-5">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-bold text-white">Compression started</h4>
          <StatusBadge status="running" dot />
        </div>
        <PromptBlock title="Passing prompt being compressed" content={event.prompt.system_prompt} />
        <div className="mt-3">
          <PromptBlock title="Passing user template" content={event.prompt.user_prompt_template} />
        </div>
      </div>
    );
  }

  return (
    <div className="p-5">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-bold text-white">Compression completed</h4>
        <StatusBadge status={event.accepted ? "passed" : "failed"} dot>
          {event.accepted ? "accepted" : "rejected"}
        </StatusBadge>
      </div>
      <PromptBlock
        title="Final prompt after compression check"
        content={event.prompt.system_prompt}
      />
      <div className="mt-3">
        <PromptBlock title="Final user template" content={event.prompt.user_prompt_template} />
      </div>
    </div>
  );
}
