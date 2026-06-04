export function DiffViewer({ diff }: { diff: string }) {
  if (!diff || diff.trim() === "") {
    return (
      <div className="rounded-lg border border-base-800 bg-base-950 p-6 text-center text-xs text-zinc-500">
        No diff available.
      </div>
    );
  }
  const lines = diff.split("\n");
  return (
    <div className="rounded-lg border border-base-800 bg-base-950 overflow-hidden">
      <div className="font-mono text-xs leading-relaxed overflow-x-auto max-h-[480px] overflow-y-auto">
        {lines.map((line, i) => {
          let cls = "text-zinc-300";
          let prefix = " ";
          if (line.startsWith("+++") || line.startsWith("---")) {
            cls = "text-zinc-500 italic";
          } else if (line.startsWith("@@")) {
            cls = "text-brand bg-brand/5";
          } else if (line.startsWith("+")) {
            cls = "bg-pass/10 text-pass";
            prefix = "+";
          } else if (line.startsWith("-")) {
            cls = "bg-fail/10 text-fail";
            prefix = "−";
          }
          return (
            <div key={i} className={`flex hover:bg-white/5 transition-colors ${cls}`}>
              <span className="w-10 shrink-0 text-right pr-2 py-0.5 text-zinc-600 select-none border-r border-base-800">
                {i + 1}
              </span>
              <span className="w-6 shrink-0 text-center text-zinc-600 select-none py-0.5">
                {prefix === "+" ? "+" : prefix === "−" ? "−" : ""}
              </span>
              <span className="px-2 py-0.5 whitespace-pre">
                {line.replace(/^[+\- ]/, "") || " "}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
