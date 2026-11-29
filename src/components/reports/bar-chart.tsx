"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

type Bar = { key: string; label: string; value: number; tooltip: string };

/**
 * Single-series vertical bar chart (one hue, so no legend — the title names it).
 * Thin bars with a 4px rounded top on a shared baseline, 2px gaps, recessive
 * axis text, and a hover/focus tooltip with a hit area taller than the bar.
 * Pair it with a table view of the same numbers for accessibility.
 */
export function BarChart({
  bars,
  title,
  formatAxis,
  showEveryNthLabel = 1,
  height = 160,
}: {
  bars: Bar[];
  title: string;
  formatAxis: (v: number) => string;
  showEveryNthLabel?: number;
  height?: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...bars.map((b) => b.value));
  const activeBar = active === null ? null : bars[active];

  return (
    <figure aria-label={title}>
      <div className="flex items-baseline justify-between gap-2 text-xs text-muted">
        <span>{formatAxis(max)}</span>
        <span className="min-h-4" aria-live="polite">
          {activeBar ? (
            <span className="font-medium text-foreground">{activeBar.tooltip}</span>
          ) : null}
        </span>
      </div>
      <div
        className="relative mt-1 flex items-end gap-[2px] border-b border-border"
        style={{ height }}
        onMouseLeave={() => setActive(null)}
      >
        {bars.map((b, i) => (
          <button
            key={b.key}
            type="button"
            className="group flex h-full min-w-0 flex-1 items-end focus:outline-none"
            aria-label={b.tooltip}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
          >
            <span
              className={cn(
                "block w-full rounded-t-[4px] bg-brand transition-opacity",
                active !== null && active !== i && "opacity-40",
                "group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-foreground",
              )}
              style={{ height: b.value > 0 ? `${Math.max(2, (b.value / max) * 100)}%` : 0 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-[2px] text-[10px] text-muted" aria-hidden="true">
        {bars.map((b, i) => (
          <span
            key={b.key}
            className="flex min-w-0 flex-1 justify-center overflow-visible whitespace-nowrap"
          >
            {i % showEveryNthLabel === 0 ? b.label : ""}
          </span>
        ))}
      </div>
    </figure>
  );
}
