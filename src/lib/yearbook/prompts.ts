import { CATEGORY_LABELS } from "../../content/en";
import type { Contribution } from "../domain/types";

const MAX_PROMPTS = 3;
const GENERIC = [
  "Who was it for, and what did you hope they would do with it?",
  "What did you learn by sharing it that you wouldn't have learned alone?",
  "What would you like to share next year?",
];

/**
 * Questions to help the owner write their own story. Built only from their approved items for the
 * year; no text is generated for them and nothing is counted.
 */
export function storyPrompts(items: Contribution[], favoriteId: string | null): string[] {
  const favorite = items.find((c) => c.id === favoriteId) ?? null;
  const prompts: string[] = [];
  if (favorite) prompts.push(`Why is “${favorite.title}” your favorite?`);
  const categories = [...new Set(items.map((c) => c.category))];
  if (categories.length > 1) {
    prompts.push(`You shared ${categories.map((c) => CATEGORY_LABELS[c].toLowerCase()).join(" and ")}. What connects them?`);
  }
  const other = items.find((c) => c.id !== favorite?.id);
  if (other) prompts.push(`What happened after you shared “${other.title}”?`);
  return [...prompts, ...GENERIC].slice(0, MAX_PROMPTS);
}
