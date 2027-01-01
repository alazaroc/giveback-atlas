import { readFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { createServerAdmin } from "@aws-amplifygen3/auth-js/server";

/**
 * Authorization matrix against the LOCAL Amplify backend (spec R-PRI-1/2, R-QA-1), through the Data API
 * as real users. Run with `aws amplifygen3 local run` up. Creates two throwaway users and deletes them.
 */
const LOCAL_STATE = new URL("../../amplify.local.json", import.meta.url);
const endpoint: string | undefined = existsSync(LOCAL_STATE)
  ? (JSON.parse(readFileSync(LOCAL_STATE, "utf8")) as { local?: { endpoint?: string } }).local?.endpoint
  : undefined;
const KEY = "hpk_v1.local";
const PASSWORD = randomBytes(18).toString("base64");
const run = `${Date.now()}`;

type Client = ReturnType<typeof createClient>;

async function signUp(tag: string): Promise<{ db: Client; id: string; email: string }> {
  const db = createClient(endpoint!, KEY, { auth: { sessionStore: "memory" } });
  const email = `rls-${tag}-${run}@example.com`;
  const result = await db.auth.signUp.email({ email, password: PASSWORD, name: tag });
  if (result.error) throw new Error(`sign-up failed: ${result.error.message}`);
  const { data } = await db.auth.getSession();
  const id = (data as { session: { user: { id: string } } }).session.user.id;
  return { db, id, email };
}

describe.skipIf(!endpoint)("row level security (local backend)", () => {
  let a: Awaited<ReturnType<typeof signUp>>;
  let b: Awaited<ReturnType<typeof signUp>>;
  let anon: Client;
  let contributionId: string;
  let draftId: string;

  beforeAll(async () => {
    a = await signUp("a");
    b = await signUp("b");
    anon = createClient(endpoint!, KEY, { auth: { sessionStore: "memory" } });
    expect((await a.db.from("profiles").insert({ slug: `a-${run}`, display_name: "User A" })).error).toBeNull();
    expect((await b.db.from("profiles").insert({ slug: `b-${run}`, display_name: "User B" })).error).toBeNull();
  });

  afterAll(async () => {
    const admin = createServerAdmin({ baseUrl: `${endpoint}/auth` });
    for (const user of [a, b]) {
      if (!user) continue;
      await user.db.from("contributions").delete().eq("owner_id", user.id);
      await user.db.from("yearbooks").delete().eq("owner_id", user.id);
      await user.db.from("profiles").delete().eq("owner_id", user.id);
      const { error } = await admin.deleteUser({ userId: user.id });
      if (error) console.error("cleanup failed for", user.email, error);
    }
  });

  it("owner creates contributions; drafts and unpublished profiles stay private", async () => {
    const approved = await a.db
      .from("contributions")
      .insert({
        category: "articles_resources",
        role: "author",
        title: "Public guide",
        canonical_key: `url:a-${run}`,
        editorial_status: "approved",
      })
      .select("id")
      .single();
    expect(approved.error).toBeNull();
    contributionId = (approved.data as { id: string }).id;
    const draft = await a.db
      .from("contributions")
      .insert({ category: "articles_resources", role: "author", title: "Draft guide", canonical_key: `url:a-draft-${run}` })
      .select("id")
      .single();
    draftId = (draft.data as { id: string }).id;
    expect(
      (
        await a.db
          .from("contribution_urls")
          .insert({ contribution_id: contributionId, url: "https://example.com/guide", kind: "article", is_canonical: true })
      ).error,
    ).toBeNull();

    expect((await anon.from("profiles").select("slug").eq("owner_id", a.id)).data).toEqual([]);
    expect((await anon.from("contributions").select("id").eq("owner_id", a.id)).data).toEqual([]);
    expect((await b.db.from("contributions").select("id").eq("owner_id", a.id)).data).toEqual([]);
  });

  it("publishing requires consent, then exposes only approved and visible items", async () => {
    const noConsent = await a.db.from("profiles").update({ is_published: true }).eq("owner_id", a.id);
    expect(noConsent.error).not.toBeNull();

    const now = new Date().toISOString();
    expect(
      (await a.db.from("profiles").update({ is_published: true, consent_at: now, published_at: now }).eq("owner_id", a.id)).error,
    ).toBeNull();

    const visible = await anon.from("contributions").select("id, contribution_urls(url)").eq("owner_id", a.id);
    expect((visible.data as { id: string }[]).map((r) => r.id)).toEqual([contributionId]);
    expect((visible.data as { contribution_urls: unknown[] }[])[0].contribution_urls).toHaveLength(1);

    await a.db.from("contributions").update({ visibility: "hidden" }).eq("id", contributionId);
    expect((await anon.from("contributions").select("id").eq("owner_id", a.id)).data).toEqual([]);
    expect((await anon.from("contribution_urls").select("id").eq("contribution_id", contributionId)).data).toEqual([]);
    await a.db.from("contributions").update({ visibility: "visible" }).eq("id", contributionId);

    const profile = await anon.from("profiles").select("slug, consent_at").eq("owner_id", a.id);
    expect(profile.error?.code).toBe("42501"); // consent_at is not granted to anon

    // Country is optional, owner-writable and public only on a published profile (Discover map).
    expect((await a.db.from("profiles").update({ country: "ES" }).eq("owner_id", a.id)).error).toBeNull();
    expect((await a.db.from("profiles").update({ country: "spain" }).eq("owner_id", a.id)).error).not.toBeNull();
    const country = await anon.from("profiles").select("country").eq("owner_id", a.id).single();
    expect((country.data as { country: string }).country).toBe("ES");
    expect((await anon.from("profiles").select("country").eq("owner_id", b.id)).data).toEqual([]);

    // LinkedIn and GitHub handles are optional, owner-writable, validated, and public only on a published profile.
    const social = { github_login: "octocat", linkedin_handle: "jane-doe" };
    expect((await a.db.from("profiles").update(social).eq("owner_id", a.id)).error).toBeNull();
    expect((await a.db.from("profiles").update({ github_login: "not a login" }).eq("owner_id", a.id)).error).not.toBeNull();
    expect((await a.db.from("profiles").update({ linkedin_handle: "x" }).eq("owner_id", a.id)).error).not.toBeNull();
    const links = await anon.from("profiles").select("github_login, linkedin_handle").eq("owner_id", a.id).single();
    expect(links.data).toEqual(social);
    expect((await anon.from("profiles").select("github_login").eq("owner_id", b.id)).data).toEqual([]);
    expect((await b.db.from("profiles").update({ github_login: "hijack" }).eq("owner_id", a.id).select("owner_id")).data ?? []).toEqual([]);
  });

  it("another user cannot change, link into or feature someone else's rows", async () => {
    const update = await b.db.from("contributions").update({ title: "Hijacked" }).eq("id", contributionId).select("id");
    expect(update.data ?? []).toEqual([]);
    const del = await b.db.from("contributions").delete().eq("id", draftId).select("id");
    expect(del.data ?? []).toEqual([]);

    const link = await b.db
      .from("contribution_urls")
      .insert({ contribution_id: contributionId, url: "https://evil.example.com", kind: "other" });
    expect(link.error).not.toBeNull();

    const yb = await b.db.from("yearbooks").insert({ year: 2026 }).select("id").single();
    expect(yb.error).toBeNull();
    const feature = await b.db
      .from("yearbook_features")
      .insert({ yearbook_id: (yb.data as { id: string }).id, contribution_id: contributionId, position: 1 });
    expect(feature.error).not.toBeNull();

    const takeover = await b.db.from("contributions").insert({
      owner_id: a.id,
      category: "articles_resources",
      role: "author",
      title: "Planted",
      canonical_key: `url:planted-${run}`,
    });
    expect(takeover.error).not.toBeNull();
  });

  it("server-only columns cannot be written by users", async () => {
    expect((await a.db.from("contributions").update({ verified: true }).eq("id", contributionId)).error).not.toBeNull();
    expect((await a.db.from("profiles").update({ is_demo: true }).eq("owner_id", a.id)).error).not.toBeNull();
    expect((await a.db.from("profiles").update({ verified_github_login: "octocat" }).eq("owner_id", a.id)).error).not.toBeNull();
  });

  it("anonymous visitors cannot write and cannot read private tables", async () => {
    expect(
      (await anon.from("contributions").insert({ category: "articles_resources", role: "author", title: "x", canonical_key: "x" })).error,
    ).not.toBeNull();
    expect((await anon.from("import_sources").select("id")).error?.code).toBe("42501");
    expect((await anon.from("import_candidates").select("id")).error?.code).toBe("42501");
    expect((await anon.from("public_fetch_cache").select("key")).error?.code).toBe("42501");
    expect((await a.db.from("public_fetch_cache").select("key")).error?.code).toBe("42501");
  });

  it("years are public with a published profile unless hidden, and features only for public items", async () => {
    const yb = await a.db.from("yearbooks").insert({ year: 2026, headline: "My year" }).select("id").single();
    const id = (yb.data as { id: string }).id;
    expect(
      (await a.db.from("yearbook_features").insert({ yearbook_id: id, contribution_id: contributionId, position: 1 })).error,
    ).toBeNull();
    expect((await a.db.from("yearbook_features").insert({ yearbook_id: id, contribution_id: draftId, position: 2 })).error).toBeNull();

    // A published profile makes the year public: no per-year publishing step.
    expect((await a.db.from("profiles").select("is_published").eq("owner_id", a.id).single()).data).toMatchObject({ is_published: true });
    expect((await anon.from("yearbooks").select("id").eq("id", id)).data).toHaveLength(1);
    const features = await anon.from("yearbook_features").select("contribution_id").eq("yearbook_id", id);
    expect((features.data as { contribution_id: string }[]).map((f) => f.contribution_id)).toEqual([contributionId]);
    expect((await anon.rpc("hidden_years", { p_owner_id: a.id })).data).toEqual([]);

    // The owner hides the year: visitors get no row, no highlights, but the year number is discoverable as hidden.
    expect((await a.db.from("yearbooks").update({ hidden: true }).eq("id", id)).error).toBeNull();
    expect((await anon.from("yearbooks").select("id").eq("id", id)).data).toEqual([]);
    expect((await anon.from("yearbook_features").select("contribution_id").eq("yearbook_id", id)).data).toEqual([]);
    expect((await anon.rpc("hidden_years", { p_owner_id: a.id })).data).toEqual([{ year: 2026 }]);
    expect((await b.db.from("yearbooks").update({ hidden: false }).eq("id", id)).data ?? []).toEqual([]);
    expect((await a.db.from("yearbooks").select("hidden").eq("id", id).single()).data).toEqual({ hidden: true });

    // Unhidden again, then the profile is unpublished: nothing is public, and no hidden year leaks.
    await a.db.from("yearbooks").update({ hidden: false }).eq("id", id);
    expect((await anon.from("yearbooks").select("id").eq("id", id)).data).toHaveLength(1);
    await a.db.from("yearbooks").update({ hidden: true }).eq("id", id);
    await a.db.from("profiles").update({ is_published: false }).eq("owner_id", a.id);
    expect((await anon.from("yearbooks").select("id").eq("id", id)).data).toEqual([]);
    expect((await anon.rpc("hidden_years", { p_owner_id: a.id })).data).toEqual([]);
  });

  it("the import tables are owner-only", async () => {
    const source = await a.db.from("import_sources").insert({ type: "github", username_or_url: "noa" }).select("id").single();
    expect(source.error).toBeNull();
    const sourceId = (source.data as { id: string }).id;
    expect(
      (await a.db.from("import_candidates").insert({ import_source_id: sourceId, external_id: "x", canonical_key: `k-${run}`, parsed: {} }))
        .error,
    ).toBeNull();
    expect((await b.db.from("import_candidates").select("id").eq("owner_id", a.id)).data).toEqual([]);
    const planted = await b.db
      .from("import_candidates")
      .insert({ import_source_id: sourceId, external_id: "y", canonical_key: `k2-${run}`, parsed: {} });
    expect(planted.error).not.toBeNull();
  });
  it("atomic saves run as the caller: no cross-user writes, and a failed save leaves nothing behind", async () => {
    const values = {
      category: "talks_workshops",
      role: "speaker",
      title: "Atomic talk",
      editorial_status: "draft",
      visibility: "visible",
      provenance: "declared",
      source_platform: "manual",
      canonical_key: `url:atomic-${run}`,
    };
    const urls = [{ url: "https://example.com/talk", kind: "event", is_canonical: true }];

    const saved = await a.db.rpc("save_contribution", { p_id: null, p_values: values, p_urls: urls });
    expect(saved.error).toBeNull();
    const id = saved.data as string;
    expect((await a.db.from("contribution_urls").select("url").eq("contribution_id", id)).data).toHaveLength(1);

    // A bad link aborts the whole save: the contribution keeps its old links.
    const broken = await a.db.rpc("save_contribution", {
      p_id: id,
      p_values: { ...values, title: "Renamed" },
      p_urls: [{ url: "https://example.com/x", kind: "not-a-kind", is_canonical: true }],
    });
    expect(broken.error).not.toBeNull();
    const after = await a.db.from("contributions").select("title, contribution_urls(url)").eq("id", id).single();
    expect(after.data).toMatchObject({ title: "Atomic talk", contribution_urls: [{ url: "https://example.com/talk" }] });

    // Someone else's id is invisible to the caller, so the function reports it as not found.
    const hijack = await b.db.rpc("save_contribution", { p_id: id, p_values: { ...values, title: "Hijacked" }, p_urls: urls });
    expect(hijack.error).not.toBeNull();
    expect(((await a.db.from("contributions").select("title").eq("id", id).single()).data as { title: string }).title).toBe("Atomic talk");

    // A yearbook can't feature another user's contribution; the failed save creates no yearbook.
    const yb = await b.db.rpc("save_yearbook", { p_year: 2030, p_values: { headline: "Borrowed" }, p_featured: [contributionId] });
    expect(yb.error).not.toBeNull();
    expect((await b.db.from("yearbooks").select("id").eq("year", 2030)).data).toEqual([]);

    expect((await anon.rpc("save_contribution", { p_id: null, p_values: values, p_urls: urls })).error).not.toBeNull();
    expect((await anon.rpc("save_yearbook", { p_year: 2031, p_values: {}, p_featured: [] })).error).not.toBeNull();
  });

  it("Discover and search-engine opt-ins are owner-only and public only on a published profile", async () => {
    expect((await a.db.from("profiles").update({ discoverable: true, allow_indexing: true }).eq("owner_id", a.id)).error).toBeNull();
    const now = new Date().toISOString();
    await a.db.from("profiles").update({ is_published: true, consent_at: now, published_at: now }).eq("owner_id", a.id);
    const listed = await anon.from("profiles").select("slug, discoverable, allow_indexing").eq("owner_id", a.id).single();
    expect(listed.data).toMatchObject({ discoverable: true, allow_indexing: true });

    const other = await b.db.from("profiles").update({ discoverable: false }).eq("owner_id", a.id).select("slug");
    expect(other.data ?? []).toEqual([]);
    expect((await anon.from("profiles").select("slug").eq("discoverable", true).eq("owner_id", b.id)).data).toEqual([]);
  });

  it("only the owner changes the photo version, and anyone can read it on a published profile", async () => {
    expect((await a.db.from("profiles").update({ avatar_version: 1 }).eq("owner_id", a.id)).error).toBeNull();
    const other = await b.db.from("profiles").update({ avatar_version: 9 }).eq("owner_id", a.id).select("slug");
    expect(other.data ?? []).toEqual([]);
    expect((await anon.from("profiles").update({ avatar_version: 9 }).eq("owner_id", a.id)).error).not.toBeNull();
    const read = await anon.from("profiles").select("avatar_version").eq("owner_id", a.id).single();
    expect(read.data).toMatchObject({ avatar_version: 1 });
  });

  it("funnel events are closed to users and visitors", async () => {
    const row = { event: "landing_visit", visitor: "abcdefghijklmnop", environment: "local" };
    expect((await anon.from("analytics_events").insert(row)).error).not.toBeNull();
    expect((await a.db.from("analytics_events").insert(row)).error).not.toBeNull();
    expect((await anon.from("analytics_events").select("id")).error?.code).toBe("42501");
    expect((await a.db.from("analytics_events").select("id")).error?.code).toBe("42501");
  });

  it("link check results are written by the server only, and readable with the link", async () => {
    const stamp = { check_status: "ok", checked_at: new Date().toISOString() };
    expect((await a.db.from("contribution_urls").update(stamp).eq("contribution_id", contributionId)).error).not.toBeNull();
    expect((await anon.from("contribution_urls").update(stamp).eq("contribution_id", contributionId)).error).not.toBeNull();
    expect(
      (
        await a.db
          .from("contribution_urls")
          .insert({ contribution_id: contributionId, url: "https://example.com/other", kind: "other", ...stamp })
      ).error,
    ).not.toBeNull();
    const read = await anon.from("contribution_urls").select("url, check_status, checked_at").eq("contribution_id", contributionId);
    expect(read.error).toBeNull();
  });
});
