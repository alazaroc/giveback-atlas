"use client";
import { createClient } from "@aws-amplifygen3/backend-client-js";

type Client = ReturnType<typeof createClient>;
let client: Client | undefined;

export function isBackendConfigured(): boolean {
  return !!process.env.AMPLIFY_BACKEND_URL && !!process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
}

/**
 * The browser client: anon until sign-in, then the user's JWT on every call.
 * sessionStore "cookie" keeps a deployed session where route handlers can read it (createServerAuth).
 */
export function backend(): Client {
  if (!client) {
    client = createClient(process.env.AMPLIFY_BACKEND_URL!, process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!, {
      auth: { sessionStore: "cookie" },
    });
  }
  return client;
}

export interface SessionUser {
  id: string;
  email?: string;
  name?: string;
  /** The photo of the sign-in provider (Google), if any. */
  image?: string | null;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const { data } = await backend().auth.getSession();
  const user = (data as { session?: { user?: SessionUser } | null } | null)?.session?.user;
  return user?.id ? user : null;
}

const AUTH_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password don't match.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "There's already an account with that email. Try signing in.",
  PASSWORD_TOO_SHORT: "Use a password with at least 10 characters.",
  INVALID_EMAIL: "Enter a valid email address.",
  TOO_MANY_REQUESTS: "Too many attempts. Wait a minute and try again.",
};

export function authErrorMessage(error: { code?: string; message?: string; status?: number } | null | undefined): string {
  if (!error) return "";
  console.error("auth error", error.code, error.message);
  if (error.code && AUTH_MESSAGES[error.code]) return AUTH_MESSAGES[error.code];
  if (error.status === 429) return AUTH_MESSAGES.TOO_MANY_REQUESTS;
  return "We couldn't sign you in. Please try again.";
}
