import { importDevto } from "./devto";
import { importGithub } from "./github";
import { importRss } from "./rss";
import { ImportError, type ImportResult, type ImportType } from "./types";

export const IMPORT_TYPES: ImportType[] = ["github", "devto", "rss"];

export function isImportType(value: unknown): value is ImportType {
  return typeof value === "string" && (IMPORT_TYPES as string[]).includes(value);
}

export function runImport(type: ImportType, input: string, maxItems: number): Promise<ImportResult> {
  if (typeof input !== "string" || input.trim().length === 0 || input.length > 500) {
    return Promise.reject(new ImportError("invalid_input", "Enter a username or address."));
  }
  switch (type) {
    case "github":
      return importGithub(input, maxItems);
    case "devto":
      return importDevto(input, maxItems);
    case "rss":
      return importRss(input, maxItems);
  }
}

/** Key for caching public upstream results; normalized so case and spacing don't bypass the cache. */
export function cacheKey(type: ImportType, input: string): string {
  return `${type}:${input.trim().toLowerCase().replace(/\/+$/, "")}`.slice(0, 600);
}
