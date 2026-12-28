import { describe, expect, it } from "vitest";
import {
  CHECK_VALID_DAYS,
  MIN_RUN_INTERVAL_HOURS,
  checkLink,
  classifyStatus,
  isRunDue,
  linkHealthLabel,
  mapLimited,
} from "@/lib/links/linkHealth";
import { SafeFetchError, safeFetch, type Resolver } from "@/lib/net/safeFetch";

const publicResolver: Resolver = async () => [{ address: "93.184.216.34", family: 4 }];

function probeWith(status: number): typeof safeFetch {
  return (raw, options) =>
    safeFetch(raw, {
      ...options,
      resolver: publicResolver,
      transport: async () => new Response("body that is never read", { status, headers: { "content-type": "text/html" } }),
    });
}

describe("classifyStatus", () => {
  it.each([
    [200, "ok"],
    [204, "ok"],
    [404, "broken"],
    [410, "broken"],
    [403, null],
    [429, null],
    [500, null],
    [503, null],
  ])("%i is %s", (status, expected) => expect(classifyStatus(status)).toBe(expected));
});

describe("checkLink (through safeFetch in probe mode)", () => {
  it("reports ok for a page that answers", async () => expect(await checkLink("https://example.com/post", probeWith(200))).toBe("ok"));
  it("reports broken for a page that is gone", async () =>
    expect(await checkLink("https://example.com/post", probeWith(404))).toBe("broken"));
  it("stays unknown when the site blocks bots", async () => expect(await checkLink("https://example.com/post", probeWith(403))).toBeNull());
  it("reports broken when the domain no longer resolves", async () => {
    const dead: typeof safeFetch = () => Promise.reject(new SafeFetchError("dns_failed", "gone"));
    expect(await checkLink("https://gone.example.com", dead)).toBe("broken");
  });
  it("never reports broken for a destination it refuses to visit", async () => {
    expect(await checkLink("https://10.0.0.1/admin")).toBeNull();
    expect(await checkLink("http://example.com/insecure")).toBeNull();
  });
});

describe("linkHealthLabel", () => {
  const now = new Date("2026-12-28T10:00:00Z");
  it("shows nothing for a link that was never checked", () => expect(linkHealthLabel({}, now)).toBeNull());
  it("shows a recent successful check with its date", () =>
    expect(linkHealthLabel({ checkStatus: "ok", checkedAt: "2026-12-20T03:00:00Z" }, now)).toEqual({ kind: "ok", date: "Dec 20, 2026" }));
  it("stops vouching for a link when the check is too old", () => {
    const old = new Date(now.getTime() - (CHECK_VALID_DAYS + 1) * 24 * 60 * 60 * 1000).toISOString();
    expect(linkHealthLabel({ checkStatus: "ok", checkedAt: old }, now)).toBeNull();
  });
  it("keeps showing a broken link however old the check is", () => {
    expect(linkHealthLabel({ checkStatus: "broken", checkedAt: "2026-01-02T00:00:00Z" }, now)?.kind).toBe("broken");
  });
});

describe("mapLimited", () => {
  it("keeps order and never runs more than the limit at once", async () => {
    let running = 0;
    let peak = 0;
    const result = await mapLimited([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running -= 1;
      return n * 2;
    });
    expect(result).toEqual([2, 4, 6, 8, 10, 12, 14]);
    expect(peak).toBeLessThanOrEqual(3);
  });
});

describe("isRunDue", () => {
  const now = new Date("2026-12-28T10:00:00Z");
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000).toISOString();
  it("runs the first time", () => expect(isRunDue(null, now)).toBe(true));
  it("skips a call soon after a run, so extra calls do no work", () => expect(isRunDue(hoursAgo(1), now)).toBe(false));
  it("runs again after the interval", () => expect(isRunDue(hoursAgo(MIN_RUN_INTERVAL_HOURS), now)).toBe(true));
  it("runs when the stored time is unreadable", () => expect(isRunDue("not a date", now)).toBe(true));
});
