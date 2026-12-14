import "server-only";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { createServerAuth } from "@aws-amplifygen3/auth-js/server";
import { cookies } from "next/headers";

function backendEnv() {
  const url = process.env.AMPLIFY_BACKEND_URL;
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY must be set");
  return { url, key };
}

export function isBackendConfigured(): boolean {
  return !!process.env.AMPLIFY_BACKEND_URL && !!process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
}

/** Anonymous client for public pages: RLS returns only what owners published. */
export function anonClient() {
  const { url, key } = backendEnv();
  return createClient(url, key, { auth: { sessionStore: "memory" } });
}

/** The signed-in user of this request, read from the session cookie the browser client keeps. */
export async function currentUser(): Promise<{ id: string; token: string } | null> {
  const { url, key } = backendEnv();
  const auth = createServerAuth({ baseUrl: `${url}/auth`, publishableKey: key, cookies: await cookies() });
  const { data } = await auth.getSession();
  const session = data?.session as { access_token?: string; user?: { id: string } } | null | undefined;
  if (!session?.user?.id || !session.access_token) return null;
  return { id: session.user.id, token: session.access_token };
}

/** A client that acts as the given user, so every query runs under that user's RLS policies. */
export function userClient(token: string) {
  const { url, key } = backendEnv();
  return createClient(url, key, { webTokenProvider: () => token });
}
