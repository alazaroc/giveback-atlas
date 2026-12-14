import type { createClient } from "@aws-amplifygen3/backend-client-js";
import {
  CONTRIBUTION_SELECT,
  YEARBOOK_SELECT,
  fromContribution,
  toContribution,
  toProfile,
  toYearbook,
  type ContributionRow,
  type ProfileRow,
  type YearbookRow,
} from "../backend/rows";
import type { Candidate, Contribution, Profile, Yearbook } from "../domain/types";
import type { ImportType, ImportedItem } from "../import/types";
import { StoreError, type CatalogStore } from "./types";

type Client = ReturnType<typeof createClient>;
type Result = { error: { code?: string; message: string } | null };

function check<T extends Result>(result: T, action: string): T {
  if (result.error) {
    console.error(`account store: ${action} failed`, result.error.code, result.error.message);
    const friendly =
      result.error.code === "WRITE_CONFLICT"
        ? "That conflicts with something you already saved."
        : `We couldn't ${action}. Please try again.`;
    throw new StoreError(friendly, result.error.code);
  }
  return result;
}

/** Signed-in store. Every call runs as the user through the Data API; RLS decides what is reachable. */
export class AccountStore implements CatalogStore {
  readonly kind = "account" as const;

  constructor(
    private readonly db: Client,
    readonly userId: string,
  ) {}

  async getProfile(): Promise<Profile | null> {
    const { data } = check(
      await this.db
        .from("profiles")
        .select("owner_id, slug, display_name, bio, badges, is_published, count_visibility")
        .eq("owner_id", this.userId)
        .maybeSingle(),
      "load your profile",
    );
    return data ? toProfile(data as ProfileRow) : null;
  }

  async createProfile(profile: Pick<Profile, "slug" | "displayName">): Promise<void> {
    check(await this.db.from("profiles").insert({ slug: profile.slug, display_name: profile.displayName }), "create your profile");
  }

  async saveProfile(profile: Profile): Promise<void> {
    check(
      await this.db
        .from("profiles")
        .update({
          slug: profile.slug,
          display_name: profile.displayName.trim(),
          bio: profile.bio.trim() || null,
          badges: profile.badges,
          count_visibility: profile.countVisibility,
        })
        .eq("owner_id", this.userId),
      "save your profile",
    );
  }

  async setPublished(published: boolean): Promise<void> {
    const now = new Date().toISOString();
    const values = published ? { is_published: true, published_at: now, consent_at: now } : { is_published: false };
    check(await this.db.from("profiles").update(values).eq("owner_id", this.userId), published ? "publish" : "unpublish");
  }

  async listContributions(): Promise<Contribution[]> {
    const { data } = check(
      await this.db
        .from("contributions")
        .select(CONTRIBUTION_SELECT)
        .eq("owner_id", this.userId)
        .order("first_published_at", { ascending: false }),
      "load your contributions",
    );
    return ((data ?? []) as ContributionRow[]).map(toContribution);
  }

  async saveContribution(contribution: Contribution): Promise<Contribution> {
    const values = fromContribution(contribution);
    const isNew = !contribution.id;
    const { data } = check(
      isNew
        ? await this.db.from("contributions").insert(values).select("id").single()
        : await this.db.from("contributions").update(values).eq("id", contribution.id).eq("owner_id", this.userId).select("id").single(),
      "save the contribution",
    );
    const id = (data as { id: string }).id;
    check(await this.db.from("contribution_urls").delete().eq("contribution_id", id), "update the links");
    check(
      await this.db
        .from("contribution_urls")
        .insert(contribution.urls.map((u) => ({ contribution_id: id, url: u.url, kind: u.kind, is_canonical: u.isCanonical }))),
      "save the links",
    );
    return { ...contribution, id };
  }

  async deleteContribution(id: string): Promise<void> {
    check(await this.db.from("contributions").delete().eq("id", id).eq("owner_id", this.userId), "delete the contribution");
  }

  async listCandidates(): Promise<Candidate[]> {
    const { data } = check(
      await this.db.from("import_candidates").select("id, review_state, verified, parsed").eq("owner_id", this.userId).order("imported_at"),
      "load imported candidates",
    );
    return ((data ?? []) as { id: string; review_state: Candidate["reviewState"]; verified: boolean; parsed: ImportedItem }[]).map(
      (row) => ({
        ...row.parsed,
        id: row.id,
        verified: row.verified,
        reviewState: row.review_state,
      }),
    );
  }

  async addCandidates(type: ImportType, input: string, items: ImportedItem[]): Promise<number> {
    const now = new Date().toISOString();
    const existing = check(
      await this.db
        .from("import_sources")
        .select("id")
        .eq("owner_id", this.userId)
        .eq("type", type)
        .eq("username_or_url", input)
        .maybeSingle(),
      "save the import",
    ).data as { id: string } | null;
    const sourceId =
      existing?.id ??
      (
        check(
          await this.db
            .from("import_sources")
            .insert({ type, username_or_url: input, status: "ok", last_checked_at: now })
            .select("id")
            .single(),
          "save the import",
        ).data as { id: string }
      ).id;
    if (existing) {
      check(
        await this.db
          .from("import_sources")
          .update({ status: items.length ? "ok" : "empty", error: null, last_checked_at: now })
          .eq("id", sourceId),
        "save the import",
      );
    }

    const known = check(await this.db.from("import_candidates").select("canonical_key").eq("owner_id", this.userId), "save the import")
      .data as { canonical_key: string }[];
    const knownKeys = new Set(known.map((k) => k.canonical_key));
    const fresh = items.filter((i) => !knownKeys.has(i.canonicalKey));
    if (fresh.length === 0) return 0;
    check(
      await this.db.from("import_candidates").insert(
        fresh.map((item) => ({
          import_source_id: sourceId,
          external_id: item.externalId,
          canonical_key: item.canonicalKey,
          parsed: item,
        })),
      ),
      "save imported candidates",
    );
    return fresh.length;
  }

  async recordImportError(type: ImportType, input: string, status: "error" | "rate_limited", message: string): Promise<void> {
    const values = { status, error: message.slice(0, 500), last_checked_at: new Date().toISOString() };
    const updated = await this.db
      .from("import_sources")
      .update(values)
      .eq("owner_id", this.userId)
      .eq("type", type)
      .eq("username_or_url", input)
      .select("id");
    if (!updated.error && (updated.data ?? []).length === 0) {
      await this.db.from("import_sources").insert({ type, username_or_url: input, ...values });
    }
  }

  async listImportSources() {
    const { data } = check(
      await this.db
        .from("import_sources")
        .select("id, type, username_or_url, status, error, last_checked_at")
        .eq("owner_id", this.userId)
        .order("created_at"),
      "load your import sources",
    );
    return (data ?? []) as {
      id: string;
      type: ImportType;
      username_or_url: string;
      status: string;
      error: string | null;
      last_checked_at: string | null;
    }[];
  }

  async setCandidateState(id: string, state: Candidate["reviewState"]): Promise<void> {
    check(
      await this.db.from("import_candidates").update({ review_state: state }).eq("id", id).eq("owner_id", this.userId),
      "update the candidate",
    );
  }

  async getYearbook(year: number): Promise<Yearbook | null> {
    const { data } = check(
      await this.db.from("yearbooks").select(YEARBOOK_SELECT).eq("owner_id", this.userId).eq("year", year).maybeSingle(),
      "load your yearbook",
    );
    return data ? toYearbook(data as YearbookRow) : null;
  }

  async saveYearbook(yearbook: Yearbook): Promise<void> {
    const values = {
      headline: yearbook.headline.trim() || null,
      narrative: yearbook.narrative.trim() || null,
      acknowledgments: yearbook.acknowledgments.trim() || null,
      favorite_contribution_id: yearbook.favoriteId,
      count_visibility: yearbook.countVisibility,
      linkedin_draft: yearbook.linkedinDraft || null,
      publication_state: yearbook.publicationState,
      revision: yearbook.revision,
    };
    const existing = check(
      await this.db.from("yearbooks").select("id").eq("owner_id", this.userId).eq("year", yearbook.year).maybeSingle(),
      "save your yearbook",
    ).data as { id: string } | null;
    const id = existing
      ? (
          check(await this.db.from("yearbooks").update(values).eq("id", existing.id).select("id").single(), "save your yearbook").data as {
            id: string;
          }
        ).id
      : (
          check(
            await this.db
              .from("yearbooks")
              .insert({ year: yearbook.year, ...values })
              .select("id")
              .single(),
            "save your yearbook",
          ).data as { id: string }
        ).id;

    check(await this.db.from("yearbook_features").delete().eq("yearbook_id", id), "save the featured items");
    if (yearbook.featuredIds.length > 0) {
      check(
        await this.db
          .from("yearbook_features")
          .insert(yearbook.featuredIds.map((contribution_id, index) => ({ yearbook_id: id, contribution_id, position: index + 1 }))),
        "save the featured items",
      );
    }
  }

  /** Everything this user owns, for the JSON export. */
  async exportAll() {
    const [profile, contributions, candidates, sources, yearbooks] = await Promise.all([
      this.getProfile(),
      this.listContributions(),
      this.listCandidates(),
      this.listImportSources(),
      this.db.from("yearbooks").select(YEARBOOK_SELECT).eq("owner_id", this.userId),
    ]);
    check(yearbooks, "export your yearbooks");
    return {
      exportedAt: new Date().toISOString(),
      profile,
      contributions,
      importSources: sources,
      importCandidates: candidates,
      yearbooks: ((yearbooks.data ?? []) as YearbookRow[]).map(toYearbook),
    };
  }
}
