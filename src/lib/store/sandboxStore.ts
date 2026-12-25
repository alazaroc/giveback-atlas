import type { Candidate, Contribution, Profile, Yearbook } from "../domain/types";
import type { ImportType, ImportedItem } from "../import/types";
import type { CatalogStore } from "./types";

const STORAGE_KEY = "giveback-sandbox-v1";
const MAX_BYTES = 1_000_000;

interface SandboxState {
  profile: Profile | null;
  contributions: Contribution[];
  candidates: Candidate[];
  yearbooks: Yearbook[];
}

const EMPTY: SandboxState = { profile: null, contributions: [], candidates: [], yearbooks: [] };

function newId(): string {
  return globalThis.crypto.randomUUID();
}

/** Browser-only store for the anonymous sandbox. Nothing leaves the browser. */
export class SandboxStore implements CatalogStore {
  readonly kind = "sandbox" as const;

  constructor(private readonly storage: Pick<Storage, "getItem" | "setItem" | "removeItem">) {}

  private read(): SandboxState {
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      return raw ? { ...EMPTY, ...(JSON.parse(raw) as SandboxState) } : { ...EMPTY };
    } catch {
      return { ...EMPTY };
    }
  }

  private write(state: SandboxState): void {
    const raw = JSON.stringify(state);
    if (raw.length > MAX_BYTES) throw new Error("The sandbox is full. Sign up to keep more contributions.");
    this.storage.setItem(STORAGE_KEY, raw);
  }

  clear(): void {
    this.storage.removeItem(STORAGE_KEY);
  }

  snapshot(): SandboxState {
    return this.read();
  }

  async getProfile() {
    return this.read().profile;
  }

  async saveProfile(profile: Profile) {
    this.write({ ...this.read(), profile: { ...profile, isPublished: false } });
  }

  async listContributions() {
    return this.read().contributions;
  }

  async saveContribution(contribution: Contribution) {
    const state = this.read();
    const saved = { ...contribution, id: contribution.id || newId() };
    const exists = state.contributions.some((c) => c.id === saved.id);
    const duplicateKey = state.contributions.some((c) => c.canonicalKey === saved.canonicalKey && c.id !== saved.id);
    if (duplicateKey) throw new Error("This contribution is already in your catalog.");
    state.contributions = exists ? state.contributions.map((c) => (c.id === saved.id ? saved : c)) : [...state.contributions, saved];
    this.write(state);
    return saved;
  }

  async deleteContribution(id: string) {
    const state = this.read();
    state.contributions = state.contributions.filter((c) => c.id !== id);
    state.yearbooks = state.yearbooks.map((y) => ({
      ...y,
      featuredIds: y.featuredIds.filter((f) => f !== id),
      favoriteId: y.favoriteId === id ? null : y.favoriteId,
    }));
    this.write(state);
  }

  async listCandidates() {
    return this.read().candidates;
  }

  async addCandidates(_type: ImportType, _input: string, items: ImportedItem[]) {
    const state = this.read();
    const known = new Set(state.candidates.map((c) => c.canonicalKey));
    const fresh = items
      .filter((item) => !known.has(item.canonicalKey))
      .map((item) => ({ ...item, id: newId(), reviewState: "pending" as const }));
    state.candidates = [...state.candidates, ...fresh];
    this.write(state);
    return fresh.length;
  }

  async setCandidateState(id: string, reviewState: Candidate["reviewState"]) {
    const state = this.read();
    state.candidates = state.candidates.map((c) => (c.id === id ? { ...c, reviewState } : c));
    this.write(state);
  }

  async deleteCandidate(id: string) {
    const state = this.read();
    state.candidates = state.candidates.filter((c) => c.id !== id);
    this.write(state);
  }

  async getYearbook(year: number) {
    return this.read().yearbooks.find((y) => y.year === year) ?? null;
  }

  async saveYearbook(yearbook: Yearbook) {
    const state = this.read();
    const draft = { ...yearbook, publicationState: "draft" as const };
    state.yearbooks = [...state.yearbooks.filter((y) => y.year !== yearbook.year), draft];
    this.write(state);
  }
}
