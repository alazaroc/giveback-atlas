"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AVATAR_SIZE, MAX_AVATAR_BYTES } from "@/lib/avatar/avatar";
import { getSessionUser } from "@/lib/backend/browser";
import { Avatar } from "../Avatar";
import { Button } from "../ui";

const WEBP_QUALITY = 0.82;
const JPEG_QUALITIES = [0.85, 0.7, 0.5];
const MAX_SOURCE_BYTES = 10 * 1024 * 1024;

/** Centers and crops the picture to a square, shrinks it to 256px and re-encodes it as WebP, all in the browser. */
async function optimize(source: Blob | HTMLImageElement): Promise<Blob> {
  const bitmap = source instanceof Blob ? await decode(source) : source;
  const width = "naturalWidth" in bitmap ? bitmap.naturalWidth : bitmap.width;
  const height = "naturalHeight" in bitmap ? bitmap.naturalHeight : bitmap.height;
  const side = Math.min(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = AVATAR_SIZE;
  canvas.getContext("2d")!.drawImage(bitmap, (width - side) / 2, (height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  const encode = (type: string, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  // Safari (and so every browser on iPhone) can't write WebP: it silently hands back a large PNG. Use JPEG there.
  const webp = await encode("image/webp", WEBP_QUALITY);
  if (webp?.type === "image/webp" && webp.size <= MAX_AVATAR_BYTES) return webp;
  for (const quality of JPEG_QUALITIES) {
    const jpeg = await encode("image/jpeg", quality);
    if (jpeg?.type === "image/jpeg" && jpeg.size <= MAX_AVATAR_BYTES) return jpeg;
  }
  throw new Error("That photo couldn't be prepared. Try another one.");
}

/** Reads the picture the person chose. createImageBitmap first; an <img> as fallback for formats it can't open there. */
async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file);
  } catch {
    const url = URL.createObjectURL(file);
    try {
      return await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("We can't open that photo here. Try a JPEG or PNG."));
        image.src = url;
      });
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

function loadExternal(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("We couldn't load your Google photo."));
    image.src = url;
  });
}

/** Sends an already optimized photo to the signed-in person's profile and returns the new photo version. */
export async function uploadAvatar(blob: Blob): Promise<number> {
  const response = await fetch("/api/avatar", { method: "PUT", headers: { "content-type": blob.type }, body: blob });
  const body = (await response.json()) as { version?: number; error?: string };
  if (!response.ok || body.version === undefined) throw new Error(body.error ?? "We couldn't save your photo.");
  return body.version;
}

/**
 * Photo picker. Normally it saves at once. With `deferred` (sign-up, before the profile exists) it only prepares the
 * photo and hands it to the parent, which uploads it once the profile is created.
 */
export function AvatarEditor({
  name,
  slug,
  version,
  onChange,
  setMessage,
  deferred,
}: {
  name: string;
  slug: string;
  version: number;
  onChange: (version: number) => void;
  deferred?: { blob: Blob | null; onPick: (blob: Blob | null) => void };
  /** Lives in the settings panel, so it survives the remount that a saved profile triggers. */
  setMessage: (message: { tone: "success" | "error"; text: string } | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [providerPhoto, setProviderPhoto] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const pendingBlob = deferred?.blob ?? null;
  const preview = useMemo(() => (pendingBlob ? URL.createObjectURL(pendingBlob) : null), [pendingBlob]);
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  useEffect(() => {
    void getSessionUser().then((user) => setProviderPhoto(user?.image ?? null));
  }, []);

  async function send(prepare: () => Promise<Blob>, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      const blob = await prepare();
      if (deferred) deferred.onPick(blob);
      else onChange(await uploadAvatar(blob));
      setMessage({ tone: "success", text: done });
    } catch (e) {
      setMessage({ tone: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (deferred) return deferred.onPick(null);
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/avatar", { method: "DELETE" });
      const body = (await response.json()) as { version?: number; error?: string };
      if (!response.ok || body.version === undefined) throw new Error(body.error ?? "We couldn't remove your photo.");
      onChange(0);
      setMessage({ tone: "success", text: "Photo removed." });
    } catch (e) {
      setMessage({ tone: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element -- a local preview of the photo the person just chose
        <img src={preview} alt="" className="h-20 w-20 shrink-0 rounded-full object-cover" />
      ) : (
        <Avatar name={name} slug={slug} version={version} size="lg" />
      )}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Choose a profile photo"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              if (file.size > MAX_SOURCE_BYTES) return setMessage({ tone: "error", text: "Choose a photo under 10 MB." });
              void send(() => optimize(file), "Photo saved.");
            }}
          />
          <Button onClick={() => input.current?.click()} disabled={busy}>
            {version > 0 || preview ? "Change photo" : "Upload photo"}
          </Button>
          {providerPhoto ? (
            <Button
              onClick={() => void send(async () => optimize(await loadExternal(providerPhoto)), "Your Google photo is saved.")}
              disabled={busy}
            >
              Use my Google photo
            </Button>
          ) : null}
          {version > 0 || preview ? (
            <Button variant="ghost" onClick={() => void remove()} disabled={busy}>
              Remove
            </Button>
          ) : null}
        </div>
        <p className="text-muted text-xs">
          Any photo from your phone or computer. We keep a small square copy; deleting your account deletes it too.
        </p>
      </div>
    </div>
  );
}
