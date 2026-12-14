"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getSessionUser, isBackendConfigured } from "@/lib/backend/browser";

/** Shows "Your profile" when signed in, otherwise "Sign in". Re-checks on navigation (sign-in, sign-out). */
export function AccountLink() {
  const [signedIn, setSignedIn] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (!isBackendConfigured()) return;
    getSessionUser()
      .then((user) => setSignedIn(!!user))
      .catch(() => setSignedIn(false));
  }, [pathname]);

  return signedIn ? (
    <Link href="/dashboard" className="bg-ink text-paper hover:bg-ink/90 rounded-lg px-3 py-2 font-semibold">
      Your profile
    </Link>
  ) : (
    <Link href="/sign-in" className="border-ink/20 text-ink hover:border-ink rounded-lg border px-3 py-2 font-semibold">
      Sign in
    </Link>
  );
}
