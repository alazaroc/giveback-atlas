import type { Candidate } from "../domain/types";

export type ImportType = "github" | "devto" | "rss";

export type ImportedItem = Omit<Candidate, "id" | "reviewState">;

export type ImportErrorCode = "not_found" | "rate_limited" | "invalid_input" | "invalid_feed" | "upstream_error";

export interface ImportResult {
  items: ImportedItem[];
  /** True when a cap stopped the import early; the user can retry for the rest later. */
  partial: boolean;
  notes: string[];
}

export class ImportError extends Error {
  constructor(
    readonly code: ImportErrorCode,
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ImportError";
  }
}

export const IMPORT_CAPS = { maxItems: 500, anonymousMaxItems: 300 } as const;
