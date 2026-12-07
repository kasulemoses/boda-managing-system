import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("rounded-2xl border border-border bg-surface p-5 shadow-card", className)}
      {...props}
    />
  );
}

export function Alert({
  tone = "danger",
  children,
}: {
  tone?: "danger" | "warning" | "info";
  children: ReactNode;
}) {
  const tones = {
    danger: "bg-danger-soft text-danger border-danger/20",
    warning: "bg-warning-soft text-foreground border-accent/30",
    info: "bg-brand-soft text-foreground border-brand/20",
  };
  return (
    <div
      role="alert"
      className={cn("rounded-xl border px-4 py-3 text-sm leading-relaxed", tones[tone])}
    >
      {children}
    </div>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-bold tracking-tight", className)}>
      <svg viewBox="0 0 512 512" aria-hidden="true" className="size-8 shrink-0">
        <rect width="512" height="512" rx="112" fill="var(--brand)" />
        <path
          d="M176 384V128h104c56 0 92 34 92 84s-36 84-92 84h-48v88z"
          fill="none"
          stroke="#fff"
          strokeWidth="44"
          strokeLinejoin="round"
        />
        <circle cx="384" cy="392" r="28" fill="var(--accent)" />
      </svg>
      <span>
        Park<span className="text-brand">Ezzy</span>
      </span>
    </span>
  );
}
