import { lookup as dnsLookup } from "node:dns/promises";
import { isIP, type LookupFunction } from "node:net";
import { Agent, fetch as undiciFetch } from "undici";
import { isBlockedAddress } from "./ipRanges";

export const FETCH_LIMITS = {
  timeoutMs: 8_000,
  maxBytes: 2 * 1024 * 1024,
  maxRedirects: 3,
} as const;

const USER_AGENT = "GivebackYearbook/1.0 (+https://github.com/alazaroc/giveback-atlas)";

export type FetchErrorCode =
  | "invalid_url"
  | "blocked_destination"
  | "dns_failed"
  | "too_many_redirects"
  | "timeout"
  | "too_large"
  | "unexpected_content_type"
  | "http_error"
  | "network_error";

export class SafeFetchError extends Error {
  constructor(
    readonly code: FetchErrorCode,
    message: string,
    readonly status?: number,
    readonly headers?: Headers,
  ) {
    super(message);
    this.name = "SafeFetchError";
  }
}

export type Resolver = (hostname: string) => Promise<{ address: string; family: number }[]>;

const defaultResolver: Resolver = (hostname) => dnsLookup(hostname, { all: true, verbatim: true });

export interface SafeFetchOptions {
  accept: string[];
  /** Link checks: any status and content type is an answer; the body is never read. */
  probe?: boolean;
  headers?: Record<string, string>;
  resolver?: Resolver;
  /** Test seam: replaces the network call, receives the validated address. */
  transport?: (url: URL, address: string, headers: Record<string, string>, signal: AbortSignal) => Promise<Response>;
}

export interface SafeResponse {
  url: string;
  status: number;
  headers: Headers;
  body: string;
}

/** Validates scheme, port, credentials and host shape. Only public https URLs pass. */
export function parsePublicUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SafeFetchError("invalid_url", "That doesn't look like a web address.");
  }
  if (url.protocol !== "https:") throw new SafeFetchError("invalid_url", "Only https:// addresses can be read.");
  if (url.port && url.port !== "443") throw new SafeFetchError("blocked_destination", "Only the standard https port is allowed.");
  if (url.username || url.password) throw new SafeFetchError("invalid_url", "Addresses with credentials are not allowed.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) throw new SafeFetchError("blocked_destination", "Use a domain name, not an IP address.");
  if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".internal") || host === "localhost") {
    throw new SafeFetchError("blocked_destination", "That address is not on the public internet.");
  }
  return url;
}

async function resolvePublic(hostname: string, resolver: Resolver): Promise<string> {
  let answers: { address: string; family: number }[];
  try {
    answers = await resolver(hostname);
  } catch {
    throw new SafeFetchError("dns_failed", "We couldn't find that website.");
  }
  if (answers.length === 0) throw new SafeFetchError("dns_failed", "We couldn't find that website.");
  // Reject if ANY answer is private: a mixed answer is a classic rebinding trick.
  if (answers.some((a) => isBlockedAddress(a.address))) {
    throw new SafeFetchError("blocked_destination", "That address is not on the public internet.");
  }
  return answers[0].address;
}

function pinnedAgent(address: string): Agent {
  const lookup: LookupFunction = (_hostname, options, callback) => {
    const family = isIP(address);
    if (typeof options === "object" && options && "all" in options && options.all) {
      (callback as unknown as (err: null, list: { address: string; family: number }[]) => void)(null, [{ address, family }]);
    } else {
      callback(null, address, family);
    }
  };
  return new Agent({ connect: { lookup, timeout: FETCH_LIMITS.timeoutMs }, maxRedirections: 0 } as ConstructorParameters<typeof Agent>[0]);
}

function networkTransport(cleanup: (() => Promise<void>)[]) {
  return async (url: URL, address: string, headers: Record<string, string>, signal: AbortSignal): Promise<Response> => {
    const dispatcher = pinnedAgent(address);
    cleanup.push(() => dispatcher.close());
    try {
      const response = await undiciFetch(url, { headers, redirect: "manual", signal, dispatcher });
      return response as unknown as Response;
    } catch (error) {
      if (signal.aborted) throw new SafeFetchError("timeout", "The website took too long to answer.");
      console.error("safeFetch network error", url.hostname, (error as Error).message);
      throw new SafeFetchError("network_error", "We couldn't reach that website.");
    }
  };
}

async function readCapped(response: Response, signal: AbortSignal): Promise<string> {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (declared > FETCH_LIMITS.maxBytes) throw new SafeFetchError("too_large", "That page is too large to read.");
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      if (signal.aborted) throw new SafeFetchError("timeout", "The website took too long to answer.");
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > FETCH_LIMITS.maxBytes) throw new SafeFetchError("too_large", "That page is too large to read.");
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(chunks));
}

/**
 * Fetches a public https URL with SSRF protections: DNS pinned to a validated public address,
 * manual redirects (each hop re-validated), timeout, body size cap and content-type allowlist.
 */
export async function safeFetch(raw: string, options: SafeFetchOptions): Promise<SafeResponse> {
  const resolver = options.resolver ?? defaultResolver;
  const cleanup: (() => Promise<void>)[] = [];
  const transport = options.transport ?? networkTransport(cleanup);
  const signal = AbortSignal.timeout(FETCH_LIMITS.timeoutMs);
  const headers = { "user-agent": USER_AGENT, accept: options.accept.join(", "), ...options.headers };

  try {
    return await fetchWithRedirects(parsePublicUrl(raw), resolver, transport, headers, options, signal);
  } finally {
    await Promise.all(cleanup.map((close) => close().catch(() => undefined)));
  }
}

async function fetchWithRedirects(
  start: URL,
  resolver: Resolver,
  transport: NonNullable<SafeFetchOptions["transport"]>,
  headers: Record<string, string>,
  { accept, probe = false }: SafeFetchOptions,
  signal: AbortSignal,
): Promise<SafeResponse> {
  let current = start;
  for (let hop = 0; hop <= FETCH_LIMITS.maxRedirects; hop += 1) {
    const address = await resolvePublic(current.hostname, resolver);
    const response = await transport(current, address, headers, signal);

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => undefined);
      if (!location) throw new SafeFetchError("http_error", "The website sent an invalid redirect.", response.status);
      current = parsePublicUrl(new URL(location, current).toString());
      continue;
    }
    if (probe) {
      await response.body?.cancel().catch(() => undefined);
      return { url: current.toString(), status: response.status, headers: response.headers, body: "" };
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new SafeFetchError("http_error", `The website answered with status ${response.status}.`, response.status, response.headers);
    }
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!accept.some((allowed) => type === allowed)) {
      await response.body?.cancel().catch(() => undefined);
      throw new SafeFetchError("unexpected_content_type", "That address doesn't contain the expected kind of content.");
    }
    const body = await readCapped(response, signal);
    return { url: current.toString(), status: response.status, headers: response.headers, body };
  }
  throw new SafeFetchError("too_many_redirects", "The website redirected too many times.");
}
