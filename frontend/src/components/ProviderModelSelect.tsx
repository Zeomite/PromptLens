import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api";

export function ProviderModelSelect({
  provider,
  model,
  onChange,
  label,
  compact = false,
}: {
  provider: string;
  model: string;
  onChange: (provider: string, model: string) => void;
  label?: string;
  compact?: boolean;
}) {
  const { data: providers, isLoading } = useQuery({
    queryKey: ["providers"],
    queryFn: () => api.listProviders(),
    staleTime: 60_000,
  });

  const current = providers?.find((p) => p.name === provider);
  const models = current?.models ?? [];

  useEffect(() => {
    if (!providers || providers.length === 0) return;
    if (!provider) {
      const first = providers[0];
      onChange(first.name, first.models[0] ?? "");
      return;
    }
    if (current && !current.models.includes(model)) {
      onChange(current.name, current.models[0] ?? "");
    }
  }, [providers, provider, model, current, onChange]);

  const missing = !provider || !model;

  return (
    <div className={compact ? "space-y-1.5" : "space-y-2"}>
      {label && (
        <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500">
          {label}
          {missing && <span className="ml-2 text-fail normal-case font-medium">required</span>}
        </label>
      )}
      <div className="grid grid-cols-2 gap-2">
        <select
          className="w-full bg-base-900 border border-base-700 rounded-md px-2.5 py-2 text-xs font-medium text-white outline-none focus:border-brand transition-colors disabled:opacity-50"
          value={provider}
          onChange={(e) => {
            const p = providers?.find((x) => x.name === e.target.value);
            onChange(e.target.value, p?.models[0] ?? "");
          }}
          disabled={isLoading || !providers}
        >
          {!provider && <option value="">Provider…</option>}
          {providers?.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>
        <select
          className="w-full bg-base-900 border border-base-700 rounded-md px-2.5 py-2 text-xs font-mono text-white outline-none focus:border-brand transition-colors disabled:opacity-50"
          value={model}
          onChange={(e) => onChange(provider, e.target.value)}
          disabled={!current}
        >
          {!model && <option value="">Model…</option>}
          {models.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
