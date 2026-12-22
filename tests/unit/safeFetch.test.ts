import { describe, expect, it } from "vitest";
import { isBlockedAddress } from "@/lib/net/ipRanges";
import { FETCH_LIMITS, SafeFetchError, parsePublicUrl, safeFetch, type Resolver } from "@/lib/net/safeFetch";
import { toIsoDate, toPlainText } from "@/lib/net/sanitize";

const publicResolver: Resolver = async () => [{ address: "93.184.216.34", family: 4 }];

function respond(body: string, init: { status?: number; type?: string; headers?: Record<string, string> } = {}) {
  return new Response(body, {
    status: init.status ?? 200,
    headers: { "content-type": init.type ?? "application/json", ...init.headers },
  });
}

async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "ok";
  } catch (error) {
    return error instanceof SafeFetchError ? error.code : `unexpected:${(error as Error).message}`;
  }
}

describe("isBlockedAddress", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "::1",
    "fe80::1",
    "fc00::1",
    "fd12:3456::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:a9fe:a9fe",
    "not-an-ip",
  ])("blocks %s", (address) => {
    expect(isBlockedAddress(address)).toBe(true);
  });

  it.each(["93.184.216.34", "140.82.112.3", "2606:4700::6810:84e5"])("allows public %s", (address) => {
    expect(isBlockedAddress(address)).toBe(false);
  });
});

describe("parsePublicUrl", () => {
  it.each([
    "http://example.com",
    "https://127.0.0.1/",
    "https://[::1]/",
    "https://localhost/",
    "https://intranet/",
    "https://example.com:8443/",
    "https://user:pass@example.com/",
    "file:///etc/passwd",
    "https://metadata.internal/",
  ])("rejects %s", (url) => {
    expect(() => parsePublicUrl(url)).toThrow(SafeFetchError);
  });
});

describe("safeFetch", () => {
  it("returns the body for an allowed content type", async () => {
    const result = await safeFetch("https://api.example.com/x", {
      accept: ["application/json"],
      resolver: publicResolver,
      transport: async () => respond('{"ok":true}'),
    });
    expect(JSON.parse(result.body)).toEqual({ ok: true });
  });

  it("refuses a host that resolves to a private address, including mixed answers (rebinding)", async () => {
    const privateOnly: Resolver = async () => [{ address: "10.0.0.5", family: 4 }];
    const mixed: Resolver = async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ];
    const transport = async () => respond("{}");
    expect(await code(safeFetch("https://evil.example.com", { accept: ["application/json"], resolver: privateOnly, transport }))).toBe(
      "blocked_destination",
    );
    expect(await code(safeFetch("https://evil.example.com", { accept: ["application/json"], resolver: mixed, transport }))).toBe(
      "blocked_destination",
    );
  });

  it("connects only to the address it validated", async () => {
    const seen: string[] = [];
    await safeFetch("https://api.example.com/x", {
      accept: ["application/json"],
      resolver: publicResolver,
      transport: async (_url, address) => {
        seen.push(address);
        return respond("{}");
      },
    });
    expect(seen).toEqual(["93.184.216.34"]);
  });

  it("re-validates every redirect hop and blocks a redirect to the metadata service", async () => {
    const transport = async (url: URL) =>
      url.hostname === "start.example.com"
        ? respond("", { status: 302, headers: { location: "https://169.254.169.254/latest/meta-data" } })
        : respond("{}");
    expect(await code(safeFetch("https://start.example.com", { accept: ["application/json"], resolver: publicResolver, transport }))).toBe(
      "blocked_destination",
    );
  });

  it("blocks a redirect to a hostname that resolves privately", async () => {
    const resolver: Resolver = async (host) => [{ address: host === "inner.example.com" ? "192.168.0.10" : "93.184.216.34", family: 4 }];
    const transport = async (url: URL) =>
      url.hostname === "start.example.com"
        ? respond("", { status: 301, headers: { location: "https://inner.example.com/" } })
        : respond("{}");
    expect(await code(safeFetch("https://start.example.com", { accept: ["application/json"], resolver, transport }))).toBe(
      "blocked_destination",
    );
  });

  it("stops after too many redirects", async () => {
    let hop = 0;
    const transport = async () => respond("", { status: 302, headers: { location: `https://r${++hop}.example.com/` } });
    expect(await code(safeFetch("https://start.example.com", { accept: ["application/json"], resolver: publicResolver, transport }))).toBe(
      "too_many_redirects",
    );
  });

  it("caps the body size while streaming, even without content-length", async () => {
    const big = "x".repeat(FETCH_LIMITS.maxBytes + 10);
    const transport = async () => new Response(new Blob([big]).stream(), { headers: { "content-type": "application/json" } });
    expect(await code(safeFetch("https://big.example.com", { accept: ["application/json"], resolver: publicResolver, transport }))).toBe(
      "too_large",
    );
  });

  it("refuses a declared oversized body and unexpected content types", async () => {
    const declared = async () => respond("{}", { headers: { "content-length": String(FETCH_LIMITS.maxBytes + 1) } });
    expect(
      await code(safeFetch("https://a.example.com", { accept: ["application/json"], resolver: publicResolver, transport: declared })),
    ).toBe("too_large");
    const html = async () => respond("<html>", { type: "text/html" });
    expect(
      await code(safeFetch("https://a.example.com", { accept: ["application/json"], resolver: publicResolver, transport: html })),
    ).toBe("unexpected_content_type");
  });

  it("reports HTTP errors with their status", async () => {
    const transport = async () => respond("nope", { status: 404 });
    await expect(
      safeFetch("https://a.example.com", { accept: ["application/json"], resolver: publicResolver, transport }),
    ).rejects.toMatchObject({
      code: "http_error",
      status: 404,
    });
  });

  it("reports DNS failures in plain language", async () => {
    const resolver: Resolver = async () => {
      throw new Error("ENOTFOUND");
    };
    expect(
      await code(
        safeFetch("https://nowhere.example.com", { accept: ["application/json"], resolver, transport: async () => respond("{}") }),
      ),
    ).toBe("dns_failed");
  });
});

describe("sanitize", () => {
  it("turns hostile HTML into short plain text", () => {
    expect(toPlainText("<p>Hello <script>alert(1)</script><b>world</b> &amp; &#x263A;</p>", 100)).toBe("Hello world & ☺");
    expect(toPlainText("a\u0000b\u202ec", 10)).toBe("abc");
    // A "Read more" teaser at the end of a feed excerpt is a dead end: it goes, the text before it stays.
    expect(toPlainText("<p>How I cut our build time in half by caching dependencies… <a href='/x'>Read more...</a></p>", 300)).toBe(
      "How I cut our build time in half by caching dependencies",
    );
    expect(toPlainText("A short guide to retries. The post A short guide appeared first on Some Blog.", 300)).toBe(
      "A short guide to retries.",
    );
    expect(toPlainText("Read more about retries and why they matter in distributed systems.", 300)).toContain("Read more about retries");
    expect(toPlainText("word ".repeat(50), 20).length).toBeLessThanOrEqual(20);
    expect(toPlainText(42, 10)).toBe("");
    expect(toPlainText("Spain&amp;apos;s user groups", 50)).toBe("Spain's user groups");
  });

  it("parses dates into YYYY-MM-DD and rejects nonsense", () => {
    expect(toIsoDate("Sat, 07 Jun 2025 10:00:00 GMT")).toBe("2025-06-07");
    expect(toIsoDate("not a date")).toBeNull();
    expect(toIsoDate("1970-01-01")).toBeNull();
  });
});
