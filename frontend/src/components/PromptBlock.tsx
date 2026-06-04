import { useState } from "react";
import { Copy, Check } from "lucide-react";

export function PromptBlock({
  title,
  content,
  copyable = true,
  maxHeight = "max-h-80",
}: {
  title?: string;
  content: string;
  copyable?: boolean;
  maxHeight?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg border border-base-800 bg-base-950 overflow-hidden">
      {(title || copyable) && (
        <div className="flex items-center justify-between px-4 py-2 border-b border-base-800 bg-base-900/60">
          {title && (
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              {title}
            </span>
          )}
          {copyable && (
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(content);
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              }}
              className="inline-flex items-center gap-1.5 text-[10px] font-medium text-zinc-500 hover:text-brand transition-colors"
              type="button"
            >
              {copied ? (
                <>
                  <Check className="size-3" /> Copied
                </>
              ) : (
                <>
                  <Copy className="size-3" /> Copy
                </>
              )}
            </button>
          )}
        </div>
      )}
      <pre
        className={`font-mono text-xs leading-relaxed text-zinc-300 p-4 overflow-auto whitespace-pre-wrap break-words ${maxHeight}`}
      >
        {content || <span className="text-zinc-600 italic">empty</span>}
      </pre>
    </div>
  );
}
