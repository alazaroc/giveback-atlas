export const MAX_ENTRIES = 8;

/** Several usernames or addresses at once, separated by spaces, commas or new lines. Duplicates are dropped. */
export function splitEntries(raw: string): string[] {
  return [...new Set(raw.split(/[\s,]+/).filter(Boolean))].slice(0, MAX_ENTRIES);
}
