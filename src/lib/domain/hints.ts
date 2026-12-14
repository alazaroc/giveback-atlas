import type { Category } from "./types";

export interface ReviewHint {
  code: "certification" | "attendance" | "cancelled" | "challenge_entry";
  message: string;
}

const RULES: { code: ReviewHint["code"]; pattern: RegExp; message: string; categories?: Category[] }[] = [
  {
    code: "certification",
    pattern: /\b(certif\w*|i passed|passed (the|my) [a-z0-9 -]*exam|exam guide|renewed)\b/i,
    message: "This looks certification-related. A useful study guide can count as a resource; the certification itself doesn't.",
  },
  {
    code: "attendance",
    pattern: /\b(attended|attending|i went to|my trip to)\b/i,
    message: "Attending an event doesn't count on its own. Keep it if you organized, hosted, volunteered or spoke.",
    categories: ["community_events", "talks_workshops"],
  },
  {
    code: "cancelled",
    pattern: /\b(cancel+ed|postponed|did not happen|didn't happen|no llegó)\b/i,
    message: "Only delivered talks and events that happened count.",
  },
  {
    code: "challenge_entry",
    pattern: /\b(hackathon|challenge entry|my submission)\b/i,
    message: "A challenge project counts only if it became a public, useful resource.",
  },
];

/** Gentle review hints shown next to a candidate. They never block saving: the owner decides. */
export function reviewHints(item: { title: string; description: string; category: Category }): ReviewHint[] {
  const text = `${item.title} ${item.description}`;
  return RULES.filter((rule) => (!rule.categories || rule.categories.includes(item.category)) && rule.pattern.test(text)).map(
    ({ code, message }) => ({ code, message }),
  );
}
