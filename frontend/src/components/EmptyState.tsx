import type { ReactNode } from "react";

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-6 border-2 border-dashed border-base-800 rounded-2xl text-center">
      <div className="size-12 rounded-full bg-base-900 flex items-center justify-center border border-base-700 mb-4 text-zinc-500">
        {icon ?? <span className="text-lg">+</span>}
      </div>
      <h3 className="text-white font-medium">{title}</h3>
      {description && <p className="text-zinc-500 text-sm mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
