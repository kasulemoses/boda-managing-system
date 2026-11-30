"use client";

import { Camera, ImagePlus, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { compressPhoto, type PhotoKind } from "@/lib/photos";

export type PickedPhoto = { blob: Blob; previewUrl: string };

function kb(bytes: number) {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Take a photo with the phone camera, or pick one from the gallery / a file on a
 * computer. The photo is shrunk on the device straight away (see compressPhoto),
 * and the final size is shown so staff can see it's light on data.
 */
export function usePhotoPicker(kind: PhotoKind, max = 1) {
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Free preview memory when photos are removed or the form closes.
  const latest = useRef(photos);
  useEffect(() => {
    latest.current = photos;
  }, [photos]);
  useEffect(() => () => latest.current.forEach((p) => URL.revokeObjectURL(p.previewUrl)), []);

  async function add(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const room = max - (max === 1 ? 0 : photos.length);
      const picked: PickedPhoto[] = [];
      for (const file of [...files].slice(0, Math.max(1, room))) {
        const blob = await compressPhoto(file, kind);
        picked.push({ blob, previewUrl: URL.createObjectURL(blob) });
      }
      setPhotos((current) => {
        if (max === 1) {
          current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
          return picked.slice(0, 1);
        }
        return [...current, ...picked].slice(0, max);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't use that photo.");
    } finally {
      setBusy(false);
    }
  }

  function remove(index: number) {
    setPhotos((current) => {
      URL.revokeObjectURL(current[index].previewUrl);
      return current.filter((_, i) => i !== index);
    });
  }

  return { photos, busy, error, add, remove, max };
}

export function PhotoPicker({
  picker,
  label,
  hint,
  current,
}: {
  picker: ReturnType<typeof usePhotoPicker>;
  label: string;
  hint?: string;
  /** Shown when nothing new is picked (e.g. the existing photo). */
  current?: React.ReactNode;
}) {
  const cameraId = useId();
  const galleryId = useId();
  const { photos, busy, error, add, remove, max } = picker;
  const full = max > 1 && photos.length >= max;
  const total = photos.reduce((t, p) => t + p.blob.size, 0);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">
        {label} <span className="font-normal text-muted">(optional)</span>
      </span>
      {hint && <span className="-mt-1 text-sm text-muted">{hint}</span>}

      <div className="flex flex-wrap items-center gap-3">
        {photos.length === 0 && current}
        {photos.map((p, i) => (
          <span key={p.previewUrl} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
            <img
              src={p.previewUrl}
              alt={`${label} ${i + 1}`}
              className="size-20 rounded-xl object-cover sm:size-24"
            />
            <button
              type="button"
              onClick={() => remove(i)}
              aria-label={`Remove photo ${i + 1}`}
              className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full bg-foreground text-background shadow"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </span>
        ))}
      </div>

      {!full && (
        <div className="flex flex-wrap gap-2">
          <label htmlFor={cameraId} className={cn(busy && "pointer-events-none opacity-50")}>
            <input
              id={cameraId}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => {
                add(e.target.files);
                e.target.value = "";
              }}
            />
            <span className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold hover:bg-surface-muted">
              <Camera className="size-4" aria-hidden="true" />
              {busy ? "Processing…" : photos.length && max === 1 ? "Retake" : "Take photo"}
            </span>
          </label>
          <label htmlFor={galleryId} className={cn(busy && "pointer-events-none opacity-50")}>
            <input
              id={galleryId}
              type="file"
              accept="image/*"
              multiple={max > 1}
              className="sr-only"
              onChange={(e) => {
                add(e.target.files);
                e.target.value = "";
              }}
            />
            <span className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-semibold text-muted hover:bg-surface-muted hover:text-foreground">
              <ImagePlus className="size-4" aria-hidden="true" />
              From gallery
            </span>
          </label>
        </div>
      )}
      {photos.length > 0 && (
        <span className="text-xs text-muted" aria-live="polite">
          {photos.length > 1 ? `${photos.length} photos, ` : ""}
          {kb(total)} to upload
          {max > 1 && ` · up to ${max}`}
        </span>
      )}
      {error && <span className="text-sm text-danger">{error}</span>}
    </div>
  );
}
