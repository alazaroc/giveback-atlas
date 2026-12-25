"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { track } from "@/lib/analytics/client";
import { safeNext } from "@/lib/auth/redirect";
import { authErrorMessage, backend, getSessionUser, isBackendConfigured } from "@/lib/backend/browser";
import { Button, Field, Notice, Skeleton, inputClass } from "./ui";

function withParam(path: string, key: string, value: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}${key}=${value}`;
}

/**
 * `embedded` is the sign-up step inside the trial window: no page heading, the trial is always the origin,
 * the name comes from the trial, and switching between sign-up and sign-in happens in place (`onSwitchMode`).
 */
export function AuthForm({
  mode,
  embedded = false,
  trialName = "",
  onSwitchMode,
}: {
  mode: "sign-in" | "sign-up";
  embedded?: boolean;
  trialName?: string;
  onSwitchMode?: (mode: "sign-in" | "sign-up") => void;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const fromTrial = embedded || params.get("from") === "try";
  // Coming from the trial, land on the dashboard with ?from=try so the trial is saved right away.
  const destination = safeNext(params.get("next"), fromTrial ? "/dashboard?from=try" : "/dashboard");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState(trialName);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // null while we ask the backend which sign-in methods it serves: the whole form appears at once, never piece by piece.
  const [google, setGoogle] = useState<boolean | null>(isBackendConfigured() ? null : false);

  // The session is restored in the browser (refresh token), so the server can't always tell. Until it is known, no form.
  const [sessionChecked, setSessionChecked] = useState(embedded || !isBackendConfigured());

  // A signed-in person never sees the sign-in or sign-up form: they go straight to where they were headed.
  useEffect(() => {
    if (embedded || !isBackendConfigured()) return;
    let cancelled = false;
    getSessionUser()
      .then((user) => (user ? router.replace(destination) : !cancelled && setSessionChecked(true)))
      .catch(() => !cancelled && setSessionChecked(true));
    return () => {
      cancelled = true;
    };
  }, [embedded, router, destination]);

  // Show "Continue with Google" only where the backend serves it (deployed environments, not the local stack).
  useEffect(() => {
    if (!isBackendConfigured()) return;
    backend()
      .auth.getMethods()
      .then(({ data }) => setGoogle(!!data?.social.some((p) => p.id === "google")))
      .catch(() => setGoogle(false));
  }, []);

  async function continueWithGoogle() {
    setError(null);
    setBusy(true);
    if (mode === "sign-up") track("signup_started", "google");
    const target = mode === "sign-up" ? withParam(destination, "signup", "google") : destination;
    const callbackURL = `${window.location.origin}${target}`;
    const { data, error: socialError } = await backend().auth.signIn.social({ provider: "google", callbackURL });
    if (socialError || !data?.url) {
      setError(authErrorMessage(socialError as { code?: string; message?: string } | null) || "Google sign-in isn't available right now.");
      setBusy(false);
      return;
    }
    window.location.assign(data.url);
  }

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
    if (mode === "sign-up") track("signup_started", "email");
    try {
      const result =
        mode === "sign-up"
          ? await backend().auth.signUp.email({ email: email.trim(), password, name: name.trim() || email.split("@")[0] })
          : await backend().auth.signIn.email({ email: email.trim(), password });
      if (result.error) {
        setError(authErrorMessage(result.error as { code?: string; message?: string; status?: number }));
        return;
      }
      if (mode === "sign-up") track("signup_completed", "email");
      router.push(destination);
      router.refresh();
    } catch (err) {
      console.error("auth request failed", err);
      setError("We couldn't reach the sign-in service. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  if (!sessionChecked) {
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <Skeleton lines={3} />
      </div>
    );
  }

  return (
    <div className={embedded ? "" : "mx-auto max-w-md px-4 py-14"}>
      {embedded ? null : (
        <>
          <h1 className="font-serif text-3xl font-semibold">{mode === "sign-up" ? "Create your account" : "Welcome back"}</h1>
          <p className="text-muted mt-2 text-sm">
            {mode === "sign-up"
              ? "Next you choose your address and decide whether to publish. You can change it at any time."
              : "Sign in to edit your catalog and publish your profile."}
          </p>
        </>
      )}
      {google === null ? (
        <div className="mt-6">
          <Skeleton lines={2} />
        </div>
      ) : null}
      {google !== null && fromTrial && !embedded ? (
        <div className="mt-4">
          <Notice tone="info">Your trial stays safe in this browser. As soon as you&apos;re in, we save it to your account.</Notice>
        </div>
      ) : null}
      {google ? (
        <div className="mt-6">
          <Button onClick={() => void continueWithGoogle()} disabled={busy} className="w-full">
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
              <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
              <path
                fill="#34A853"
                d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"
              />
              <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8z" />
              <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.8 3.6-4.9 6.7-4.9z" />
            </svg>
            Continue with Google
          </Button>
          <p className="text-muted mt-4 text-center text-xs">or use your email</p>
        </div>
      ) : null}
      {google === null ? null : (
        <form onSubmit={submit} className="border-line bg-card mt-6 space-y-4 rounded-2xl border p-6" noValidate>
          {mode === "sign-up" && !embedded ? (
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
      )}
      {embedded ? (
        <p className="mt-4 text-center text-sm">
          {mode === "sign-up" ? "Already have an account? " : "New here? "}
          <button
            type="button"
            onClick={() => onSwitchMode?.(mode === "sign-up" ? "sign-in" : "sign-up")}
            className="text-accent-strong cursor-pointer font-semibold underline"
          >
            {mode === "sign-up" ? "Sign in" : "Create an account"}
          </button>
        </p>
      ) : (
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
              <Link href={`/sign-up${fromTrial ? "?from=try" : ""}`} className="text-accent-strong font-semibold underline">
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
      )}
    </div>
  );
}
