"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { backend, getSessionUser, isBackendConfigured } from "@/lib/backend/browser";
import { AccountStore } from "@/lib/store/accountStore";
import { Avatar } from "./Avatar";

interface Me {
  name: string;
  slug: string;
  avatarVersion: number;
  /** The photo of the sign-in provider (Google), used until the person uploads their own. */
  providerImage: string | null;
}

/** Signed in: a round photo (or initial) that opens the workspace. Signed out: "Sign in". Re-checks on navigation. */
export function AccountLink() {
  const [me, setMe] = useState<Me | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (!isBackendConfigured()) return;
    let cancelled = false;
    getSessionUser()
      .then(async (user) => {
        if (!user) return null;
        const profile = await new AccountStore(backend(), user.id).getProfile().catch(() => null);
        return {
          name: profile?.displayName || user.name || user.email || "",
          slug: profile?.slug ?? "",
          avatarVersion: profile?.avatarVersion ?? 0,
          providerImage: user.image ?? null,
        };
      })
      .then((value) => !cancelled && setMe(value))
      .catch(() => !cancelled && setMe(null));
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  if (!me) {
    return (
      <Link href="/sign-in" className="border-ink/20 text-ink hover:border-ink rounded-lg border px-3 py-2 font-semibold">
        Sign in
      </Link>
    );
  }
  return (
    <Link href="/dashboard" aria-label="Your workspace" title={me.name || "Your workspace"} className="rounded-full">
      {me.avatarVersion === 0 && me.providerImage ? (
        <span className="bg-sage inline-flex h-10 w-10 overflow-hidden rounded-full">
          {/* eslint-disable-next-line @next/next/no-img-element -- the provider's own photo, shown as is */}
          <img src={me.providerImage} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
        </span>
      ) : (
        <Avatar name={me.name} slug={me.slug} version={me.avatarVersion} />
      )}
    </Link>
  );
}
