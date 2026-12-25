import type { Candidate, Contribution, Profile, Yearbook } from "../domain/types";
import type { ImportType, ImportedItem } from "../import/types";

/**
 * One interface for both experiences: the browser-only sandbox (/try) and a signed-in account.
 * The account implementation goes through the Data API, so RLS enforces ownership.
 */
export interface CatalogStore {
  readonly kind: "sandbox" | "account";
  getProfile(): Promise<Profile | null>;
  saveProfile(profile: Profile): Promise<void>;
  listContributions(): Promise<Contribution[]>;
  saveContribution(contribution: Contribution): Promise<Contribution>;
  deleteContribution(id: string): Promise<void>;
  listCandidates(): Promise<Candidate[]>;
  addCandidates(type: ImportType, input: string, items: ImportedItem[]): Promise<number>;
  setCandidateState(id: string, state: Candidate["reviewState"]): Promise<void>;
  deleteCandidate(id: string): Promise<void>;
  getYearbook(year: number): Promise<Yearbook | null>;
  saveYearbook(yearbook: Yearbook): Promise<void>;
}

export class StoreError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "StoreError";
  }
}

export function emptyYearbook(year: number): Yearbook {
  return {
    year,
    headline: "",
    narrative: "",
    acknowledgments: "",
    favoriteId: null,
    featuredIds: [],
    countVisibility: {},
    linkedinDraft: "",
    publicationState: "draft",
    revision: 1,
  };
}
