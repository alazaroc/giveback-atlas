"use client";
import { useEffect, useRef, useState } from "react";
import { AVATAR_SIZE, MAX_AVATAR_BYTES } from "@/lib/avatar/avatar";
import { getSessionUser } from "@/lib/backend/browser";
import { Avatar } from "../Avatar";
import { Button } from "../ui";

const WEBP_QUALITY = 0.82;
const MAX_SOURCE_BYTES = 10 * 1024 * 1024;

/** Centers and crops the picture to a square, shrinks it to 256px and re-encodes it as WebP, all in the browser. */
async function optimize(source: Blob | HTMLImageElement): Promise<Blob> {
  const bitmap = source instanceof Blob ? await createImageBitmap(source) : source;
  const width = "naturalWidth" in bitmap ? bitmap.naturalWidth : bitmap.width;
  const height = "naturalHeight" in bitmap ? bitmap.naturalHeight : bitmap.height;
  const side = Math.min(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = AVATAR_SIZE;
  canvas.getContext("2d")!.drawImage(bitmap, (width - side) / 2, (height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", WEBP_QUALITY));
  if (!blob || blob.size > MAX_AVATAR_BYTES) throw new Error("That photo couldn't be prepared. Try another one.");
  return blob;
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

export function AvatarEditor({
  name,
  slug,
  version,
  onChange,
  setMessage,
}: {
  name: string;
  slug: string;
  version: number;
  onChange: (version: number) => void;
  /** Lives in the settings panel, so it survives the remount that a saved profile triggers. */
  setMessage: (message: { tone: "success" | "error"; text: string } | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [providerPhoto, setProviderPhoto] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void getSessionUser().then((user) => setProviderPhoto(user?.image ?? null));
  }, []);

  async function send(prepare: () => Promise<Blob>, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      const blob = await prepare();
      const response = await fetch("/api/avatar", { method: "PUT", headers: { "content-type": "image/webp" }, body: blob });
      const body = (await response.json()) as { version?: number; error?: string };
      if (!response.ok || body.version === undefined) throw new Error(body.error ?? "We couldn't save your photo.");
      onChange(body.version);
      setMessage({ tone: "success", text: done });
    } catch (e) {
      setMessage({ tone: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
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
      <Avatar name={name} slug={slug} version={version} size="lg" />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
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
            {version > 0 ? "Change photo" : "Upload photo"}
          </Button>
          {providerPhoto ? (
            <Button
              onClick={() => void send(async () => optimize(await loadExternal(providerPhoto)), "Your Google photo is saved.")}
              disabled={busy}
            >
              Use my Google photo
            </Button>
          ) : null}
          {version > 0 ? (
            <Button variant="ghost" onClick={() => void remove()} disabled={busy}>
              Remove
            </Button>
          ) : null}
        </div>
        <p className="text-muted text-xs">JPEG, PNG or WebP. We keep a small square copy; deleting your account deletes it too.</p>
      </div>
    </div>
  );
}
