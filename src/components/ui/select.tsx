"use client";

import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";

type SelectProps = ComponentProps<"select"> & { label: string; hint?: string; error?: string };

export function Select({ label, hint, error, className, id, children, ...props }: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={selectId} className="text-sm font-medium text-foreground">
        {label}
      </label>
      <select
        id={selectId}
        aria-invalid={error ? true : undefined}
        className={cn(
          "min-h-12 rounded-xl border bg-surface px-3 text-base text-foreground shadow-card transition-[border-color,box-shadow]",
          "hover:border-border-strong focus:border-brand focus:ring-4 focus:ring-brand/15 focus:outline-none",
          error ? "border-danger focus:border-danger focus:ring-danger/15" : "border-border",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <p className="text-sm text-danger">{error}</p>
      ) : hint ? (
        <p className="text-sm text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
