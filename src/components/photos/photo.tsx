"use client";

import { Bike, ImageOff, User } from "lucide-react";
import { useState } from "react";
import { usePhotoUrl } from "@/lib/data/photos";
import { cn } from "@/lib/cn";

/** A stored photo (by Storage path), with a placeholder while loading or if missing. */
export function StoredPhoto({
  path,
  alt,
  className,
  fallback = "image",
  zoomable = false,
}: {
  path: string | null | undefined;
  alt: string;
  className?: string;
  fallback?: "rider" | "bike" | "image";
  zoomable?: boolean;
}) {
  const url = usePhotoUrl(path);
  const [open, setOpen] = useState(false);
  const Icon = fallback === "rider" ? User : fallback === "bike" ? Bike : ImageOff;

  if (!path || url === null) {
    return (
      <span
        className={cn("flex items-center justify-center bg-surface-muted text-muted", className)}
        role="img"
        aria-label={path ? `${alt} (couldn't load)` : `No ${alt.toLowerCase()}`}
      >
        <Icon className="size-1/3 max-h-10 max-w-10" aria-hidden="true" />
      </span>
    );
  }
  if (url === undefined) {
    return (
      <span className={cn("block animate-pulse bg-surface-muted", className)} aria-busy="true" />
    );
  }

  // eslint-disable-next-line @next/next/no-img-element -- signed Storage URLs; Next image optimisation isn't needed for ~60 KB photos
  const img = <img src={url} alt={alt} loading="lazy" className={cn("object-cover", className)} />;
  if (!zoomable) return img;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Enlarge ${alt}`}
        className="block"
      >
        {img}
      </button>
      {open && (
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close photo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={alt} className="max-h-full max-w-full rounded-xl object-contain" />
        </button>
      )}
    </>
  );
}
