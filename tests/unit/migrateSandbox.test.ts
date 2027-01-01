import { describe, expect, it } from "vitest";
import type { Candidate, Contribution, Profile, Yearbook } from "@/lib/domain/types";
import { emptyProgress, migrateSandbox, type MigrationProgress, type SandboxSnapshot } from "@/lib/store/migrateSandbox";
import { SandboxStore } from "@/lib/store/sandboxStore";
import { emptyYearbook } from "@/lib/store/types";

function memoryStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

function contribution(id: string, title: string): Contribution {
  return {
    id,
    category: "articles_resources",
    role: "author",
    title,
    description: "",
    firstPublishedAt: "2026-02-01",
    lastUpdatedAt: null,
    editorialStatus: "approved",
    visibility: "visible",
    provenance: "url_sourced",
    verified: false,
    sourcePlatform: "web",
    canonicalKey: `https://blog.example.com/${id}`,
    urls: [
      { url: `https://blog.example.com/${id}`, kind: "article", isCanonical: true },
      { url: `https://slides.example.com/${id}`, kind: "slides", isCanonical: false },
    ],
  };
}

const profile: Profile = {
  slug: "you",
  displayName: "You",
  bio: "I write about serverless.",
  badges: ["Community Builder"],
  isPublished: false,
  countVisibility: { articles_resources: true },
  country: null,
  discoverable: false,
  allowIndexing: false,
  avatarVersion: 0,
  githubLogin: null,
  linkedinHandle: null,
};

const candidate: Candidate = {
  id: "cand-1",
  externalId: "gh-1",
  canonicalKey: "https://github.com/me/tool",
  sourcePlatform: "github",
  category: "open_source_projects",
  role: "creator",
  title: "tool",
  description: "",
  urls: [{ url: "https://github.com/me/tool", kind: "repo", isCanonical: true }],
  firstPublishedAt: "2026-01-01",
  lastUpdatedAt: null,
  verified: true,
  reviewState: "pending",
};

function yearbook(): Yearbook {
  return {
    ...emptyYearbook(2026),
    headline: "My year",
    narrative: "Wrote and spoke.",
    acknowledgments: "Thanks to my user group.",
    favoriteId: "s-2",
    featuredIds: ["s-1", "s-2"],
  };
}

function sandbox(): SandboxSnapshot {
  return {
    profile,
    contributions: [contribution("s-1", "First"), contribution("s-2", "Second")],
    candidates: [candidate],
    yearbooks: [yearbook()],
  };
}

/** An account whose profile exists (created at sign-up) and that can be told to fail some saves. */
function account(failTitles: Set<string> = new Set()) {
  const store = new SandboxStore(memoryStorage());
  void store.saveProfile({ ...profile, bio: "", badges: [], countVisibility: {} });
  const saveContribution = store.saveContribution.bind(store);
  store.saveContribution = async (c: Contribution) => {
    if (failTitles.has(c.title)) throw new Error("Network error");
    return saveContribution(c);
  };
  return store;
}

async function run(snapshot: SandboxSnapshot, target: SandboxStore, progress: MigrationProgress) {
  let latest = progress;
  const report = await migrateSandbox(snapshot, target, progress, (p) => (latest = p));
  return { report, progress: latest };
}

describe("migrateSandbox", () => {
  it("moves contributions with all URLs, profile details, candidates and the yearbook with remapped ids", async () => {
    const target = account();
    const { report, progress } = await run(sandbox(), target, emptyProgress("u1"));

    expect(report.complete).toBe(true);
    expect(report).toMatchObject({ contributions: 2, yearbooks: 1, candidates: 1 });
    const saved = await target.listContributions();
    expect(saved.map((c) => c.urls.length)).toEqual([2, 2]);
    expect(saved.every((c) => !c.id.startsWith("s-"))).toBe(true);

    const y = await target.getYearbook(2026);
    expect(y?.favoriteId).toBe(progress.idMap["s-2"]);
    expect(y?.featuredIds).toEqual([progress.idMap["s-1"], progress.idMap["s-2"]]);
    expect(y?.acknowledgments).toBe("Thanks to my user group.");

    const p = await target.getProfile();
    expect(p).toMatchObject({ slug: "you", bio: "I write about serverless.", badges: ["Community Builder"] });
    expect((await target.listCandidates()).length).toBe(1);
  });

  it("reports a partial failure as incomplete and keeps the yearbook until its highlights exist", async () => {
    const target = account(new Set(["Second"]));
    const { report } = await run(sandbox(), target, emptyProgress("u1"));

    expect(report.complete).toBe(false);
    expect(report.failures.map((f) => f.item)).toEqual(["“Second”", "your 2026 yearbook"]);
    expect(await target.getYearbook(2026)).toBeNull();
  });

  it("retries without duplicating what was already saved", async () => {
    const failing = new Set(["Second"]);
    const target = account(failing);
    const first = await run(sandbox(), target, emptyProgress("u1"));
    failing.clear();
    const second = await run(sandbox(), target, first.progress);

    expect(second.report.complete).toBe(true);
    expect(second.report.contributions).toBe(1);
    expect((await target.listContributions()).length).toBe(2);
    expect((await target.listCandidates()).length).toBe(1);
  });

  it("matches by canonical key when progress was lost, so a fresh retry still has no duplicates", async () => {
    const target = account();
    await run(sandbox(), target, emptyProgress("u1"));
    const again = await run(sandbox(), target, emptyProgress("u1"));

    expect(again.report.complete).toBe(true);
    expect(again.report.contributions).toBe(0);
    expect((await target.listContributions()).length).toBe(2);
  });

  it("never overwrites a yearbook the account already edited", async () => {
    const target = account();
    await target.saveYearbook({ ...emptyYearbook(2026), headline: "Edited after sign-up" });
    const { report } = await run(sandbox(), target, emptyProgress("u1"));

    expect(report.complete).toBe(true);
    expect(report.yearbooks).toBe(0);
    expect((await target.getYearbook(2026))?.headline).toBe("Edited after sign-up");
  });
});
