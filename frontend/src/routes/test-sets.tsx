import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Trash2, Upload } from "lucide-react";
import { api } from "@/api";
import { PageHeader } from "@/components/PageHeader";
import { Button, Card, Input, Label, SectionHeader, Textarea } from "@/components/ui-bits";
import { EmptyState } from "@/components/EmptyState";
import { StatusBadge } from "@/components/StatusBadge";

export const Route = createFileRoute("/test-sets")({
  head: () => ({
    meta: [
      { title: "Test Sets — PromptLens" },
      {
        name: "description",
        content: "Organize reusable test sets and cases.",
      },
    ],
  }),
  component: TestSetsPage,
});

interface ImportedCase {
  input: string;
  expected_output: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseImportedCases(rawJson: string): ImportedCase[] {
  let parsed: unknown;

  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    throw new Error(error instanceof Error ? `Invalid JSON: ${error.message}` : "Invalid JSON");
  }

  const casesSource = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed["test_cases"])
      ? parsed["test_cases"]
      : null;

  if (!casesSource) {
    throw new Error("JSON must be an array of cases or an object with a test_cases array");
  }

  if (casesSource.length === 0) {
    throw new Error("JSON contains no test cases");
  }

  return casesSource.map((item, index) => {
    const caseNumber = index + 1;
    if (!isRecord(item)) {
      throw new Error(`Case #${caseNumber} must be an object`);
    }

    const input = item["input"];
    if (typeof input !== "string" || !input.trim()) {
      throw new Error(`Case #${caseNumber} missing input`);
    }

    const expectedOutput = item["expected_output"];
    if (typeof expectedOutput !== "string" || !expectedOutput.trim()) {
      throw new Error(`Case #${caseNumber} missing expected_output`);
    }

    return {
      input: input.trim(),
      expected_output: expectedOutput.trim(),
    };
  });
}

function TestSetsPage() {
  const qc = useQueryClient();
  const sets = useQuery({ queryKey: ["test-sets"], queryFn: api.listTestSets });
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected = sets.data?.find((s) => s.id === selectedId) ?? null;

  const cases = useQuery({
    queryKey: ["test-cases", selectedId],
    queryFn: () => api.listTestCases(selectedId!),
    enabled: !!selectedId,
  });

  // Create set
  const [showSetForm, setShowSetForm] = useState(false);
  const [setName, setSetName] = useState("");
  const [setDesc, setSetDesc] = useState("");
  const [showSetImport, setShowSetImport] = useState(false);
  const [newSetImportJson, setNewSetImportJson] = useState("");
  const [newSetImportError, setNewSetImportError] = useState("");
  const createSet = useMutation({
    mutationFn: async () => {
      const importedCases = newSetImportJson.trim() ? parseImportedCases(newSetImportJson) : [];
      const createdSet = await api.createTestSet({
        name: setName.trim(),
        description: setDesc.trim() || undefined,
      });

      for (const testCase of importedCases) {
        await api.createTestCase(createdSet.id, testCase);
      }

      return { set: createdSet, importedCount: importedCases.length };
    },
    onSuccess: ({ set: createdSet }) => {
      qc.invalidateQueries({ queryKey: ["test-sets"] });
      qc.invalidateQueries({ queryKey: ["test-cases", createdSet.id] });
      setSetName("");
      setSetDesc("");
      setNewSetImportJson("");
      setNewSetImportError("");
      setShowSetImport(false);
      setShowSetForm(false);
      setSelectedId(createdSet.id);
    },
    onError: (error) => {
      setNewSetImportError(error instanceof Error ? error.message : String(error));
    },
  });

  // Create case
  const [caseInput, setCaseInput] = useState("");
  const [caseExpected, setCaseExpected] = useState("");
  const [showImport, setShowImport] = useState(false);
  const [importJson, setImportJson] = useState("");
  const [importError, setImportError] = useState("");
  const [importMessage, setImportMessage] = useState("");
  const createCase = useMutation({
    mutationFn: () =>
      api.createTestCase(selectedId!, {
        input: caseInput,
        expected_output: caseExpected,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["test-cases", selectedId] });
      setCaseInput("");
      setCaseExpected("");
    },
  });

  const importCases = useMutation({
    mutationFn: async () => {
      const parsedCases = parseImportedCases(importJson);
      for (const testCase of parsedCases) {
        await api.createTestCase(selectedId!, testCase);
      }
      return parsedCases.length;
    },
    onSuccess: (count) => {
      qc.invalidateQueries({ queryKey: ["test-cases", selectedId] });
      setImportJson("");
      setImportError("");
      setImportMessage(`${count} case${count === 1 ? "" : "s"} imported.`);
      setShowImport(false);
    },
    onError: (error) => {
      setImportMessage("");
      setImportError(error instanceof Error ? error.message : String(error));
    },
  });

  const deleteCase = useMutation({
    mutationFn: (caseId: string) => api.deleteTestCase(selectedId!, caseId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["test-cases", selectedId] }),
  });

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Workspace" }, { label: "Test Sets", highlight: true }]}
        actions={
          <Button onClick={() => setShowSetForm((v) => !v)} variant="primary" size="sm">
            <Plus className="size-3.5" /> New Set
          </Button>
        }
      />
      <div className="p-8 max-w-7xl mx-auto space-y-8">
        <SectionHeader
          title="Test Sets"
          description="Group test cases to evaluate prompt versions consistently."
        />

        {showSetForm && (
          <Card className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Name</Label>
                <Input
                  value={setName}
                  onChange={(e) => setSetName(e.target.value)}
                  placeholder="Regression Set"
                />
              </div>
              <div>
                <Label hint="optional">Description</Label>
                <Input
                  value={setDesc}
                  onChange={(e) => setSetDesc(e.target.value)}
                  placeholder="What this set covers"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-between gap-2 flex-wrap">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowSetImport((value) => !value);
                  setNewSetImportError("");
                }}
              >
                <Upload className="size-3.5" /> Import JSON cases
              </Button>
              <div className="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setShowSetForm(false);
                    setNewSetImportError("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!setName.trim() || createSet.isPending}
                  onClick={() => {
                    setNewSetImportError("");
                    createSet.mutate();
                  }}
                >
                  {createSet.isPending ? "Creating…" : "Create set"}
                </Button>
              </div>
            </div>
            {showSetImport && (
              <div className="mt-4 p-4 rounded-lg border border-base-800 bg-base-950">
                <Label>Cases to import with this set</Label>
                <Textarea
                  rows={8}
                  value={newSetImportJson}
                  onChange={(event) => setNewSetImportJson(event.target.value)}
                  placeholder={`[\n  {\n    "input": "User message",\n    "expected_output": "Expected answer"\n  }\n]\n\nOr:\n{\n  "test_cases": [ ... ]\n}`}
                />
                <p className="mt-2 text-[11px] text-zinc-500">
                  Cases are validated before the set is created. Invalid JSON will block creation.
                </p>
              </div>
            )}
            {newSetImportError && (
              <p className="mt-3 text-xs text-fail font-mono">{newSetImportError}</p>
            )}
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6">
          {/* Sets list */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-500 mb-3">
              All sets · {sets.data?.length ?? 0}
            </h3>
            {sets.isLoading ? (
              <Card className="p-4 text-sm text-zinc-500">Loading…</Card>
            ) : !sets.data || sets.data.length === 0 ? (
              <EmptyState
                title="No test sets"
                description="Create one to start adding cases."
                action={
                  <Button variant="primary" size="sm" onClick={() => setShowSetForm(true)}>
                    <Plus className="size-4" /> Create set
                  </Button>
                }
              />
            ) : (
              <div className="space-y-2 max-h-[70vh] overflow-y-auto pr-1">
                {sets.data.map((s) => {
                  const isSel = s.id === selectedId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedId(s.id)}
                      className={[
                        "w-full text-left p-4 rounded-lg border transition-all",
                        isSel
                          ? "border-brand/40 bg-brand/10 ring-1 ring-brand/30"
                          : "border-base-800 bg-base-900/40 hover:bg-base-900",
                      ].join(" ")}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4
                          className={`text-sm font-semibold truncate ${isSel ? "text-brand" : "text-white"}`}
                        >
                          {s.name}
                        </h4>
                        {isSel && <StatusBadge status="selected" />}
                      </div>
                      <p className="text-xs text-zinc-500 mt-1 line-clamp-2">
                        {s.description ?? <span className="italic">No description</span>}
                      </p>
                      <p className="text-[10px] font-mono text-zinc-600 mt-2">{s.id.slice(0, 8)}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cases panel */}
          <div className="min-w-0">
            {!selected ? (
              <EmptyState
                title="Select a test set"
                description="Choose a test set from the left to view and add cases."
              />
            ) : (
              <Card className="overflow-hidden">
                <div className="px-5 py-3 border-b border-base-800 bg-base-900/60 flex items-center justify-between flex-wrap gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                        Cases for
                      </span>
                      <span className="text-sm font-semibold text-white truncate">
                        {selected.name}
                      </span>
                      <StatusBadge status="selected" />
                    </div>
                    <p className="text-[10px] font-mono text-zinc-600 mt-0.5">{selected.id}</p>
                  </div>
                  <span className="text-xs text-zinc-500 font-mono">
                    {cases.data?.length ?? 0} cases
                  </span>
                </div>

                {/* Add case */}
                <div className="p-5 border-b border-base-800 bg-base-950/40">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <Label>Input</Label>
                      <Textarea
                        rows={3}
                        value={caseInput}
                        onChange={(e) => setCaseInput(e.target.value)}
                        placeholder="User input…"
                      />
                    </div>
                    <div>
                      <Label>Expected output</Label>
                      <Textarea
                        rows={3}
                        value={caseExpected}
                        onChange={(e) => setCaseExpected(e.target.value)}
                        placeholder="What the model should produce…"
                      />
                    </div>
                  </div>
                  <div className="mt-3 flex justify-between gap-2 flex-wrap">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setShowImport((value) => !value);
                        setImportError("");
                        setImportMessage("");
                      }}
                    >
                      <Upload className="size-3.5" /> Import JSON
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!caseInput.trim() || !caseExpected.trim() || createCase.isPending}
                      onClick={() => createCase.mutate()}
                    >
                      <Plus className="size-3.5" /> Add case
                    </Button>
                  </div>
                  {importMessage && (
                    <p className="mt-3 text-xs text-pass font-mono">{importMessage}</p>
                  )}
                  {showImport && (
                    <div className="mt-4 p-4 rounded-lg border border-base-800 bg-base-950">
                      <Label>Paste JSON test cases</Label>
                      <Textarea
                        rows={8}
                        value={importJson}
                        onChange={(event) => setImportJson(event.target.value)}
                        placeholder={`[\n  {\n    "input": "User message",\n    "expected_output": "Expected answer"\n  }\n]\n\nOr:\n{\n  "test_cases": [ ... ]\n}`}
                      />
                      <p className="mt-2 text-[11px] text-zinc-500">
                        Accepts an array of cases or a sample file object with{" "}
                        <span className="font-mono text-zinc-400">test_cases</span>.
                      </p>
                      <div className="mt-3 flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setShowImport(false);
                            setImportJson("");
                            setImportError("");
                          }}
                        >
                          Cancel
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={!importJson.trim() || importCases.isPending}
                          onClick={() => {
                            setImportError("");
                            setImportMessage("");
                            importCases.mutate();
                          }}
                        >
                          {importCases.isPending ? "Importing…" : "Import cases"}
                        </Button>
                      </div>
                      {importError && (
                        <p className="mt-3 text-xs text-fail font-mono">{importError}</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Cases list */}
                <div className="max-h-[60vh] overflow-y-auto">
                  {cases.isLoading ? (
                    <p className="p-5 text-sm text-zinc-500">Loading cases…</p>
                  ) : !cases.data || cases.data.length === 0 ? (
                    <p className="p-5 text-sm text-zinc-500 italic">
                      No cases yet. Add the first one above.
                    </p>
                  ) : (
                    <ul className="divide-y divide-base-800">
                      {cases.data.map((c, i) => (
                        <li key={c.id} className="p-5">
                          <div className="flex items-center justify-between mb-2 gap-3 flex-wrap">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold font-mono px-1.5 py-0.5 rounded bg-base-800 text-zinc-300">
                                #{i + 1}
                              </span>
                              <span className="text-[10px] font-mono text-zinc-600">
                                {c.id.slice(0, 8)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => deleteCase.mutate(c.id)}
                              className="text-zinc-600 hover:text-fail transition-colors"
                              title="Delete case"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-brand mb-1">
                                Input
                              </div>
                              <pre className="font-mono text-xs text-zinc-300 whitespace-pre-wrap break-words bg-base-950 border border-base-800 rounded p-3 max-h-40 overflow-auto">
                                {c.input}
                              </pre>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-pass mb-1">
                                Expected
                              </div>
                              <pre className="font-mono text-xs text-zinc-300 whitespace-pre-wrap break-words bg-base-950 border border-base-800 rounded p-3 max-h-40 overflow-auto">
                                {c.expected_output}
                              </pre>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
