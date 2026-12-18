import type { Candidate, Contribution, Profile, Yearbook } from "../domain/types";
import type { ImportType, ImportedItem } from "../import/types";
import type { CatalogStore } from "./types";

/** What the anonymous sandbox holds (see SandboxStore). */
export interface SandboxSnapshot {
  profile: Profile | null;
  contributions: Contribution[];
  candidates: Candidate[];
  yearbooks: Yearbook[];
}

/**
 * Progress kept in the browser between attempts, so a retry continues where the last one stopped
 * and never creates a second copy. It is bound to one account.
 */
export interface MigrationProgress {
  userId: string;
  /** sandbox contribution id → account contribution id */
  idMap: Record<string, string>;
  profileDone: boolean;
  candidatesDone: boolean;
  yearsDone: number[];
}

export interface MigrationFailure {
  item: string;
  message: string;
}

export interface MigrationReport {
  contributions: number;
  yearbooks: number;
  candidates: number;
  failures: MigrationFailure[];
  /** True when everything was saved; only then may the sandbox be cleared. */
  complete: boolean;
}

export type AccountTarget = Pick<
  CatalogStore,
  "getProfile" | "saveProfile" | "listContributions" | "saveContribution" | "addCandidates" | "getYearbook" | "saveYearbook"
>;

export function emptyProgress(userId: string): MigrationProgress {
  return { userId, idMap: {}, profileDone: false, candidatesDone: false, yearsDone: [] };
}

const IMPORT_TYPES: Partial<Record<Candidate["sourcePlatform"], ImportType>> = { github: "github", devto: "devto", rss: "rss" };

function message(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Unknown error";
}

function toImported(c: Candidate): ImportedItem {
  return {
    externalId: c.externalId,
    canonicalKey: c.canonicalKey,
    sourcePlatform: c.sourcePlatform,
    category: c.category,
    role: c.role,
    title: c.title,
    description: c.description,
    urls: c.urls,
    firstPublishedAt: c.firstPublishedAt,
    lastUpdatedAt: c.lastUpdatedAt,
    verified: c.verified,
  };
}

function hasContent(y: Yearbook): boolean {
  return !!(y.headline || y.narrative || y.acknowledgments || y.favoriteId || y.featuredIds.length);
}

function hasProfileDetails(profile: SandboxSnapshot["profile"]): boolean {
  return !!profile && !!(profile.bio || profile.badges.length || Object.keys(profile.countVisibility).length);
}

/** Everything in the trial worth saving, even before any contribution is approved (profile details, a yearbook draft, candidates). */
export function trialItemCount(sandbox: SandboxSnapshot): number {
  return (
    sandbox.contributions.length +
    sandbox.candidates.filter((c) => c.reviewState === "pending" || c.reviewState === "later").length +
    sandbox.yearbooks.filter(hasContent).length +
    (hasProfileDetails(sandbox.profile) ? 1 : 0)
  );
}

/**
 * Moves the sandbox into an account. Idempotent: contributions already in the account (same canonical key)
 * are matched instead of duplicated; yearbook references are remapped to the account's ids; progress is
 * saved after every step through `onProgress`. It never deletes anything: the caller clears the sandbox
 * only when `complete` is true.
 */
export async function migrateSandbox(
  sandbox: SandboxSnapshot,
  account: AccountTarget,
  progress: MigrationProgress,
  onProgress: (p: MigrationProgress) => void,
): Promise<MigrationReport> {
  const report: MigrationReport = { contributions: 0, yearbooks: 0, candidates: 0, failures: [], complete: false };
  const save = () => onProgress({ ...progress, idMap: { ...progress.idMap }, yearsDone: [...progress.yearsDone] });

  // 1. Contributions (with all their links). Match by canonical key first so a retry never duplicates.
  let existing: Contribution[];
  try {
    existing = await account.listContributions();
  } catch (error) {
    report.failures.push({ item: "your account's contributions", message: message(error) });
    return report;
  }
  const byKey = new Map(existing.map((c) => [c.canonicalKey, c.id]));
  for (const c of sandbox.contributions) {
    if (progress.idMap[c.id]) continue;
    const match = byKey.get(c.canonicalKey);
    if (match) {
      progress.idMap[c.id] = match;
      save();
      continue;
    }
    try {
      const saved = await account.saveContribution({ ...c, id: "" });
      progress.idMap[c.id] = saved.id;
      byKey.set(c.canonicalKey, saved.id);
      report.contributions += 1;
      save();
    } catch (error) {
      report.failures.push({ item: `“${c.title}”`, message: message(error) });
    }
  }

  // 2. Profile details the account doesn't have yet (name and address come from the sign-up).
  if (!progress.profileDone && sandbox.profile) {
    try {
      const current = await account.getProfile();
      if (current) {
        await account.saveProfile({
          ...current,
          bio: current.bio || sandbox.profile.bio,
          badges: current.badges.length ? current.badges : sandbox.profile.badges,
          countVisibility: Object.keys(current.countVisibility).length ? current.countVisibility : sandbox.profile.countVisibility,
        });
      }
      progress.profileDone = true;
      save();
    } catch (error) {
      report.failures.push({ item: "your profile details", message: message(error) });
    }
  }

  // 3. Candidates still waiting for review, grouped by source. The account ignores ones it already has.
  if (!progress.candidatesDone) {
    try {
      const pending = sandbox.candidates.filter((c) => c.reviewState === "pending" || c.reviewState === "later");
      const groups = new Map<ImportType, ImportedItem[]>();
      for (const c of pending) {
        const type = IMPORT_TYPES[c.sourcePlatform];
        if (!type) continue;
        groups.set(type, [...(groups.get(type) ?? []), toImported(c)]);
      }
      for (const [type, items] of groups) report.candidates += await account.addCandidates(type, "trial", items);
      progress.candidatesDone = true;
      save();
    } catch (error) {
      report.failures.push({ item: "imported candidates", message: message(error) });
    }
  }

  // 4. Yearbooks, with favorite and highlights pointing at the account's ids. An existing account
  //    yearbook with content wins (it was edited after signing up), so a retry never overwrites it.
  for (const y of sandbox.yearbooks) {
    if (progress.yearsDone.includes(y.year) || !hasContent(y)) continue;
    const missing = [y.favoriteId, ...y.featuredIds].filter((id): id is string => !!id && !progress.idMap[id]);
    if (missing.length) {
      report.failures.push({ item: `your ${y.year} yearbook`, message: "Some of its highlights were not saved yet." });
      continue;
    }
    try {
      const current = await account.getYearbook(y.year);
      if (!current || !hasContent(current)) {
        await account.saveYearbook({
          ...y,
          favoriteId: y.favoriteId ? progress.idMap[y.favoriteId] : null,
          featuredIds: y.featuredIds.map((id) => progress.idMap[id]),
          publicationState: "draft",
          revision: (current?.revision ?? 0) + 1,
        });
        report.yearbooks += 1;
      }
      progress.yearsDone.push(y.year);
      save();
    } catch (error) {
      report.failures.push({ item: `your ${y.year} yearbook`, message: message(error) });
    }
  }

  report.complete = report.failures.length === 0;
  return report;
}
