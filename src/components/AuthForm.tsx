"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authErrorMessage, backend, isBackendConfigured } from "@/lib/backend/browser";
import { Button, Field, Notice, inputClass } from "./ui";

function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const params = useSearchParams();
  const fromTrial = params.get("from") === "try";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isBackendConfigured()) {
      setError("Accounts aren't available right now. You can still use the trial.");
      return;
    }
    if (mode === "sign-up" && password.length < 10) {
      setError("Use a password with at least 10 characters.");
      return;
    }
    setBusy(true);
    try {
      const result =
        mode === "sign-up"
          ? await backend().auth.signUp.email({ email: email.trim(), password, name: name.trim() || email.split("@")[0] })
          : await backend().auth.signIn.email({ email: email.trim(), password });
      if (result.error) {
        setError(authErrorMessage(result.error as { code?: string; message?: string; status?: number }));
        return;
      }
      router.push(safeNext(params.get("next")));
      router.refresh();
    } catch (err) {
      console.error("auth request failed", err);
      setError("We couldn't reach the sign-in service. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <h1 className="font-serif text-3xl font-semibold">{mode === "sign-up" ? "Create your account" : "Welcome back"}</h1>
      <p className="text-muted mt-2 text-sm">
        {mode === "sign-up"
          ? "Your profile stays private until you choose to publish it."
          : "Sign in to edit your catalog and publish your profile."}
      </p>
      {fromTrial ? (
        <div className="mt-4">
          <Notice tone="info">Your trial catalog stays in this browser. After you sign up, you can bring it into your account.</Notice>
        </div>
      ) : null}
      <form onSubmit={submit} className="border-line bg-card mt-6 space-y-4 rounded-2xl border p-6" noValidate>
        {mode === "sign-up" ? (
          <Field label="Name" htmlFor="auth-name">
            <input id="auth-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={inputClass} />
          </Field>
        ) : null}
        <Field label="Email" htmlFor="auth-email">
          <input
            id="auth-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            className={inputClass}
          />
        </Field>
        <Field label="Password" htmlFor="auth-password" hint={mode === "sign-up" ? "At least 10 characters." : undefined}>
          <input
            id="auth-password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
            className={inputClass}
          />
        </Field>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" variant="primary" disabled={busy} className="w-full">
          {busy ? "One moment…" : mode === "sign-up" ? "Create account" : "Sign in"}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm">
        {mode === "sign-up" ? (
          <>
            Already have an account?{" "}
            <Link href={`/sign-in${fromTrial ? "?from=try" : ""}`} className="text-accent-strong font-semibold underline">
              Sign in
            </Link>
          </>
        ) : (
          <>
            New here?{" "}
            <Link href="/sign-up" className="text-accent-strong font-semibold underline">
              Create an account
            </Link>{" "}
            or{" "}
            <Link href="/try" className="text-accent-strong font-semibold underline">
              try it without one
            </Link>
            .
          </>
        )}
      </p>
    </div>
  );
}
