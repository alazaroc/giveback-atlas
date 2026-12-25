import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";
import { safeNext } from "@/lib/auth/redirect";
import { currentUser, isBackendConfigured } from "@/lib/backend/server";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };

/** Read per request: a signed-in person is sent on before any form is drawn. The browser re-checks (AuthForm). */
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; from?: string }> }) {
  const { next, from } = await searchParams;
  if (isBackendConfigured()) {
    const user = await currentUser().catch(() => null);
    if (user) redirect(safeNext(next, from === "try" ? "/dashboard?from=try" : "/dashboard"));
  }
  return (
    <Suspense>
      <AuthForm mode="sign-up" />
    </Suspense>
  );
}
