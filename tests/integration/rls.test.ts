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

  it("yearbooks are public only when published, and features only for public items", async () => {
    const yb = await a.db.from("yearbooks").insert({ year: 2026, headline: "My year" }).select("id").single();
    const id = (yb.data as { id: string }).id;
    expect(
      (await a.db.from("yearbook_features").insert({ yearbook_id: id, contribution_id: contributionId, position: 1 })).error,
    ).toBeNull();
    expect((await a.db.from("yearbook_features").insert({ yearbook_id: id, contribution_id: draftId, position: 2 })).error).toBeNull();

    expect((await anon.from("yearbooks").select("id").eq("id", id)).data).toEqual([]);
    await a.db.from("yearbooks").update({ publication_state: "published" }).eq("id", id);
    expect((await anon.from("yearbooks").select("id").eq("id", id)).data).toHaveLength(1);
    const features = await anon.from("yearbook_features").select("contribution_id").eq("yearbook_id", id);
    expect((features.data as { contribution_id: string }[]).map((f) => f.contribution_id)).toEqual([contributionId]);

    await a.db.from("profiles").update({ is_published: false }).eq("owner_id", a.id);
    expect((await anon.from("yearbooks").select("id").eq("id", id)).data).toEqual([]);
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
});
