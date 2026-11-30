"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert, Card } from "@/components/ui/misc";
import { authErrorMessage } from "@/lib/auth/client-session";
import type { PhotoKind } from "@/lib/photos";
import { StoredPhoto } from "./photo";
import { PhotoPicker, usePhotoPicker } from "./photo-picker";

/** Current photo + take/choose a new one + save (rider and bike pages). */
export function PhotoEditor({
  kind,
  title,
  path,
  onSave,
}: {
  kind: PhotoKind;
  title: string;
  path: string | null;
  onSave: (photo: Blob) => Promise<void>;
}) {
  const picker = usePhotoPicker(kind);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const picked = picker.photos[0];

  async function save() {
    if (!picked) return;
    setPending(true);
    setError(null);
    try {
      await onSave(picked.blob);
      picker.remove(0);
      setSaved(true);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-3">
        <PhotoPicker
          picker={picker}
          label={path ? "Change photo" : "Add a photo"}
          current={
            <StoredPhoto
              path={path}
              alt={title}
              fallback={kind === "rider" ? "rider" : "bike"}
              className="size-32 rounded-2xl sm:size-40"
              zoomable
            />
          }
        />
      </div>
      {picked && (
        <div className="mt-3 flex gap-2">
          <Button onClick={save} disabled={pending}>
            {pending ? "Uploading…" : "Save photo"}
          </Button>
          <Button variant="ghost" onClick={() => picker.remove(0)} disabled={pending}>
            Cancel
          </Button>
        </div>
      )}
      {saved && !picked && <p className="mt-2 text-sm text-brand">Photo saved.</p>}
      {error && (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      )}
    </Card>
  );
}
