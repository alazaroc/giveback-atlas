"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { rememberMe, useMe, type Me } from "@/lib/auth/me";
import { backend, getSessionUser, isBackendConfigured } from "@/lib/backend/browser";
import { AccountStore } from "@/lib/store/accountStore";
import { Avatar } from "./Avatar";

async function loadMe(): Promise<Me | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const profile = await new AccountStore(backend(), user.id).getProfile().catch(() => null);
  return {
    name: profile?.displayName || user.name || user.email || "",
    slug: profile?.slug ?? "",
    avatarVersion: profile?.avatarVersion ?? 0,
    providerImage: user.image ?? null,
  };
}

function Photo({ me }: { me: Me }) {
  if (me.avatarVersion === 0 && me.providerImage) {
    return (
      <span className="bg-sage inline-flex h-10 w-10 overflow-hidden rounded-full">
        {/* eslint-disable-next-line @next/next/no-img-element -- the provider's own photo, shown as is */}
        <img src={me.providerImage} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
      </span>
    );
  }
  return <Avatar name={me.name} slug={me.slug} version={me.avatarVersion} />;
}

const item = "hover:bg-paper-2 flex min-h-11 w-full cursor-pointer items-center rounded-lg px-3 text-left text-sm font-medium";

/**
 * Signed in: your photo, which opens a small menu (your profile, your public page, settings, sign out).
 * Signed out: "Sign in". The remembered person paints at once; the session is re-checked on every navigation.
 */
export function AccountMenu() {
  const me = useMe();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isBackendConfigured()) return;
    let cancelled = false;
    loadMe()
      .then((value) => !cancelled && rememberMe(value))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  // Before the browser has read what it remembers: a quiet placeholder of the same size, never "Sign in".
  if (me === undefined) return <span className="bg-paper-2 inline-block h-10 w-10 rounded-full" aria-hidden />;
  if (!me) {
    return (
      <Link href="/sign-in" className="border-ink/20 text-ink hover:border-ink rounded-lg border px-3 py-2 font-semibold">
        Sign in
      </Link>
    );
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Your account"
        title={me.name}
        onClick={() => setOpen((v) => !v)}
        className="cursor-pointer rounded-full"
      >
        <Photo me={me} />
      </button>
      {open ? (
        <div role="menu" className="border-line bg-card absolute right-0 z-40 mt-2 w-60 rounded-2xl border p-2 shadow-lg">
          <p className="text-muted truncate px-3 pt-1 pb-2 text-xs">{me.name}</p>
          <Link role="menuitem" href="/dashboard" className={item} onClick={() => setOpen(false)}>
            My profile
          </Link>
          {me.slug ? (
            <Link role="menuitem" href={`/u/${me.slug}`} className={item} onClick={() => setOpen(false)}>
              See my public page
            </Link>
          ) : null}
          <Link role="menuitem" href="/discover" className={item} onClick={() => setOpen(false)}>
            Discover people
          </Link>
          <Link role="menuitem" href="/dashboard/settings" className={item} onClick={() => setOpen(false)}>
            Privacy &amp; account
          </Link>
          <button
            role="menuitem"
            type="button"
            className={`${item} text-danger`}
            onClick={async () => {
              setOpen(false);
              await backend()
                .auth.signOut()
                .catch(() => undefined);
              rememberMe(null);
              router.push("/");
              router.refresh();
            }}
          >
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}
