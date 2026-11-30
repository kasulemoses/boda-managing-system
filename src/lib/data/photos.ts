"use client";

import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { useEffect, useState } from "react";
import { getClientFirebase } from "@/lib/firebase/client";
import { isOnline } from "./commit";

/** Upload a (compressed) photo to Storage. Returns its path, or null if offline. */
export async function uploadPhoto(path: string, photo: Blob): Promise<string | null> {
  if (!isOnline()) return null;
  const { storage } = getClientFirebase();
  await uploadBytes(ref(storage, path), photo, {
    contentType: photo.type || "image/jpeg",
    cacheControl: "private, max-age=31536000",
  });
  return path;
}

const urlCache = new Map<string, Promise<string>>();

function downloadUrl(path: string): Promise<string> {
  let url = urlCache.get(path);
  if (!url) {
    url = getDownloadURL(ref(getClientFirebase().storage, path));
    url.catch(() => urlCache.delete(path));
    urlCache.set(path, url);
  }
  return url;
}

/** Signed download URL for a stored photo (cached). undefined while loading, null on error. */
export function usePhotoUrl(path: string | null | undefined): string | null | undefined {
  const [state, setState] = useState<{ path: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    downloadUrl(path)
      .then((url) => !cancelled && setState({ path, url }))
      .catch(() => !cancelled && setState({ path, url: null }));
    return () => {
      cancelled = true;
    };
  }, [path]);
  if (!path) return null;
  return state?.path === path ? state.url : undefined;
}
