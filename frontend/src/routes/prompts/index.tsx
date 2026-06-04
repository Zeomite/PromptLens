import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/api";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { StatusBadge } from "@/components/StatusBadge";
import { Button, Card, Input, Label, SectionHeader, Textarea } from "@/components/ui-bits";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Prompt } from "@/types/api.types";

export const Route = createFileRoute("/prompts/")({
  head: () => ({
    meta: [
      { title: "Prompts — PromptLens" },
      { name: "description", content: "List, create, and inspect prompts." },
    ],
  }),
  component: PromptsPage,
});

function PromptsPage() {
  const qc = useQueryClient();
  const prompts = useQuery({
    queryKey: ["prompts"],
    queryFn: api.listPrompts,
  });
  const providers = useQuery({
    queryKey: ["providers"],
    queryFn: api.listProviders,
    staleTime: 60_000,
  });

  const [providerFilter, setProviderFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingPrompt, setEditingPrompt] = useState<Prompt | null>(null);

  const promptList = prompts.data ?? [];
  const filteredPrompts = promptList.filter((prompt) => {
    if (providerFilter === "all") return true;
    if (providerFilter === "none") return !prompt.latest_provider;
    return prompt.latest_provider === providerFilter;
  });
  const providerCounts = new Map<string, number>();
  for (const prompt of promptList) {
    const key = prompt.latest_provider ?? "none";
    providerCounts.set(key, (providerCounts.get(key) ?? 0) + 1);
  }

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Workspace" }, { label: "Prompts", highlight: true }]}
        actions={
          <Button onClick={() => setCreateOpen(true)} variant="primary" size="sm">
            <Plus className="size-3.5" /> Create Prompt
          </Button>
        }
      />
      <div className="p-8 max-w-6xl mx-auto space-y-8">
        <SectionHeader
          title="Prompts"
          description="A prompt is a named container. Open one to inspect and add immutable versions."
        />

        {prompts.isLoading ? (
          <Card className="p-6 text-sm text-zinc-500">Loading prompts...</Card>
        ) : prompts.isError ? (
          <Card className="p-6 text-sm text-fail">
            Could not load prompts. Check VITE_API_BASE_URL.
          </Card>
        ) : promptList.length === 0 ? (
          <EmptyState
            title="No prompts yet"
            description="Create a prompt container, then open it to add versions."
            action={
              <Button onClick={() => setCreateOpen(true)} variant="primary">
                <Plus className="size-4" /> Create prompt
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-5 items-start">
            <ProviderFilter
              providers={providers.data ?? []}
              counts={providerCounts}
              total={promptList.length}
              selected={providerFilter}
              onSelect={setProviderFilter}
            />

            {filteredPrompts.length === 0 ? (
              <EmptyState
                title="No prompts for this provider"
                description="Choose another provider filter or create a version using this provider."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredPrompts.map((prompt) => (
                  <PromptCard
                    key={prompt.id}
                    prompt={prompt}
                    onEdit={() => setEditingPrompt(prompt)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <CreatePromptDialog open={createOpen} onOpenChange={setCreateOpen} />
      <EditPromptDialog prompt={editingPrompt} onOpenChange={setEditingPrompt} />
    </>
  );
}

function ProviderFilter({
  providers,
  counts,
  total,
  selected,
  onSelect,
}: {
  providers: Array<{ name: string }>;
  counts: Map<string, number>;
  total: number;
  selected: string;
  onSelect: (provider: string) => void;
}) {
  return (
    <Card className="p-3 lg:sticky top-20">
      <p className="px-2 pt-1 pb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
        Filter by provider
      </p>
      <div className="space-y-1">
        <ProviderFilterButton
          label="All"
          count={total}
          selected={selected === "all"}
          onClick={() => onSelect("all")}
        />
        {providers.map((provider) => (
          <ProviderFilterButton
            key={provider.name}
            label={provider.name}
            count={counts.get(provider.name) ?? 0}
            selected={selected === provider.name}
            onClick={() => onSelect(provider.name)}
          />
        ))}
        {(counts.get("none") ?? 0) > 0 && (
          <ProviderFilterButton
            label="No provider"
            count={counts.get("none") ?? 0}
            selected={selected === "none"}
            onClick={() => onSelect("none")}
          />
        )}
      </div>
    </Card>
  );
}

function ProviderFilterButton({
  label,
  count,
  selected,
  onClick,
}: {
  label: string;
  count: number;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-xs font-semibold transition-colors",
        selected ? "bg-brand/15 text-brand" : "text-zinc-400 hover:text-white hover:bg-base-800",
      ].join(" ")}
    >
      <span>{label}</span>
      <span className="font-mono text-[10px]">{count}</span>
    </button>
  );
}

function PromptCard({ prompt, onEdit }: { prompt: Prompt; onEdit: () => void }) {
  return (
    <Card className="relative hover:border-brand/40 hover:bg-base-900 transition-all">
      <a href={`/prompts/${prompt.id}`} className="block p-5 pr-16">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-base font-semibold text-white truncate">{prompt.name}</h3>
            {prompt.latest_provider ? (
              <StatusBadge status="selected">{prompt.latest_provider}</StatusBadge>
            ) : (
              <StatusBadge status="neutral">No versions</StatusBadge>
            )}
          </div>
          <p className="text-xs text-zinc-500 mt-0.5 line-clamp-2">
            {prompt.description || <span className="italic">No description</span>}
          </p>
          <p className="text-[10px] font-mono text-zinc-600 mt-3">
            {new Date(prompt.created_at).toLocaleString()} · {prompt.id.slice(0, 8)}
          </p>
          {prompt.latest_model ? (
            <p className="text-[10px] font-mono text-zinc-500 mt-1">
              latest v{prompt.latest_version_number} · {prompt.latest_model}
            </p>
          ) : (
            <p className="text-[10px] font-mono text-zinc-500 mt-1">
              Open to create the first version
            </p>
          )}
        </div>
      </a>
      <Button
        variant="ghost"
        size="sm"
        onClick={onEdit}
        aria-label={`Edit ${prompt.name}`}
        className="absolute right-4 top-4 z-10"
      >
        <Pencil className="size-3.5" />
      </Button>
    </Card>
  );
}

function CreatePromptDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const create = useMutation({
    mutationFn: () =>
      api.createPrompt({
        name: name.trim(),
        description: description.trim() || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["prompts"] });
      setName("");
      setDescription("");
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl border-base-800 bg-base-950 text-white">
        <DialogHeader>
          <DialogTitle>Create prompt</DialogTitle>
          <DialogDescription>
            Create the named container first. Add system/user prompt versions after opening it.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Name</Label>
            <Input value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div>
            <Label hint="optional">Description</Label>
            <Textarea
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          {create.isError && (
            <p className="text-xs text-fail font-mono">{(create.error as Error).message}</p>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!name.trim() || create.isPending}
            onClick={() => create.mutate()}
          >
            {create.isPending ? "Creating..." : "Create prompt"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditPromptDialog({
  prompt,
  onOpenChange,
}: {
  prompt: Prompt | null;
  onOpenChange: (prompt: Prompt | null) => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    setName(prompt?.name ?? "");
    setDescription(prompt?.description ?? "");
  }, [prompt]);

  const update = useMutation({
    mutationFn: () => {
      if (!prompt) {
        throw new Error("Prompt is not selected");
      }

      return api.updatePrompt(prompt.id, {
        name: name.trim(),
        description: description.trim() || null,
      });
    },
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ["prompts"] });
      qc.invalidateQueries({ queryKey: ["prompt", updated.id] });
      onOpenChange(null);
    },
  });

  return (
    <Dialog open={!!prompt} onOpenChange={(open) => !open && onOpenChange(null)}>
      <DialogContent className="max-w-xl border-base-800 bg-base-950 text-white">
        <DialogHeader>
          <DialogTitle>Edit prompt metadata</DialogTitle>
          <DialogDescription>
            Versions stay immutable. This only changes the prompt name and description.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Name</Label>
            <Input value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div>
            <Label hint="optional">Description</Label>
            <Textarea
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          {update.isError && (
            <p className="text-xs text-fail font-mono">{(update.error as Error).message}</p>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(null)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!name.trim() || update.isPending}
            onClick={() => update.mutate()}
          >
            {update.isPending ? "Saving..." : "Save changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
