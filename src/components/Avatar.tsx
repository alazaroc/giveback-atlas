"use client";
import { useState } from "react";
import { avatarSrc } from "@/lib/avatar/avatar";

const SIZES = { sm: "h-10 w-10 text-lg", lg: "h-20 w-20 text-3xl" } as const;

/** The profile photo, or the first letter of the name while there is none (or it can't load). */
export function Avatar({ name, slug, version, size = "sm" }: { name: string; slug: string; version: number; size?: keyof typeof SIZES }) {
  const [failed, setFailed] = useState(false);
  const src = avatarSrc(slug, version);
  return (
    <span
      className={`bg-sage relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-serif text-white ${SIZES[size]}`}
    >
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- already optimized 256px WebP from our own route
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <span aria-hidden>{name.trim().charAt(0).toUpperCase() || "?"}</span>
      )}
    </span>
  );
}
