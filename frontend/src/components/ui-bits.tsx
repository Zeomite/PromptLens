import type { ButtonHTMLAttributes, InputHTMLAttributes, TextareaHTMLAttributes } from "react";

export function Button({
  className = "",
  variant = "primary",
  size = "md",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
}) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed";
  const sizes = {
    sm: "px-3 py-1.5 text-xs",
    md: "px-4 py-2 text-sm",
  };
  const variants = {
    primary:
      "bg-brand text-base-950 hover:brightness-110 shadow-[0_0_20px_rgba(34,211,238,0.18)] font-bold",
    secondary: "border border-base-700 bg-base-900 text-zinc-200 hover:bg-base-800",
    ghost: "text-zinc-400 hover:text-white hover:bg-base-800",
    danger: "border border-fail/40 bg-fail/10 text-fail hover:bg-fail/15",
  };
  return (
    <button {...props} className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} />
  );
}

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full bg-base-900 border border-base-700 rounded-md px-3 py-2 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-brand transition-colors ${className}`}
    />
  );
}

export function Textarea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`w-full bg-base-900 border border-base-700 rounded-md p-3 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-brand transition-colors font-mono leading-relaxed resize-y ${className}`}
    />
  );
}

export function Label({ children, hint }: { children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-2">
      <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500">
        {children}
      </label>
      {hint && <span className="text-[10px] text-zinc-500 font-mono">{hint}</span>}
    </div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border border-base-800 bg-base-900/50 ${className}`}>
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between mb-5 gap-4">
      <div>
        <h2 className="text-xl font-semibold text-white tracking-tight">{title}</h2>
        {description && <p className="text-sm text-zinc-500 mt-1">{description}</p>}
      </div>
      {action}
    </div>
  );
}
