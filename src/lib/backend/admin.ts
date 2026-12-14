import "server-only";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { createServerAdmin, defaultChainCredentialsProvider } from "@aws-amplifygen3/auth-js/server";

/**
 * service_role access (bypasses RLS), signed with the environment role (SigV4).
 * Only two callers (design A2): account deletion and the public fetch cache.
 */
function backendUrl(): string {
  const url = process.env.AMPLIFY_BACKEND_URL;
  if (!url) throw new Error("AMPLIFY_BACKEND_URL must be set");
  return url;
}

export function serviceClient() {
  return createClient(backendUrl(), { awsCredentialsProvider: defaultChainCredentialsProvider("serviceClient") });
}

export function authAdmin() {
  return createServerAdmin({ baseUrl: `${backendUrl()}/auth` });
}
