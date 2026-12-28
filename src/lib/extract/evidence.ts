import { CATEGORY_RULES } from "@/lib/domain/categories";
import { CATEGORIES, LIMITS, type Category, type Role } from "@/lib/domain/types";

/**
 * The model only proposes. Everything it says is checked here against the page text it was given,
 * and anything that is not literally on the page is dropped. Pure functions: no network, no model.
 */

/** Lowercase, no accents, single spaces, typographic quotes and dashes folded: "Lázaro’s—talk" → "lazaro's-talk". */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const MIN_TOKEN = 2;

function nameTokens(name: string): string[] {
  return normalize(name)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= MIN_TOKEN);
}

/** How far apart two parts of a name may be and still count as the name ("Alejandro Lázaro Chueca"). */
const NAME_SPAN = 40;

/**
 * Where the person's name appears in normalized text: their first name followed, within a few words, by
 * another part of it ("alejandro lazaro"). A single-word name must appear as a whole word.
 */
export function nameHits(normalizedText: string, name: string): number[] {
  const tokens = nameTokens(name);
  if (tokens.length === 0) return [];
  const word = (t: string) => new RegExp(`(?<![a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])`, "g");
  const firstHits = [...normalizedText.matchAll(word(tokens[0]))].map((m) => m.index ?? 0);
  if (tokens.length === 1) return firstHits;
  const others = tokens.slice(1).map(word);
  return firstHits.filter((at) => {
    const window = normalizedText.slice(at, at + tokens[0].length + NAME_SPAN);
    return others.some((re) => {
      re.lastIndex = 0;
      return re.test(window);
    });
  });
}

const WINDOW_BEFORE = 400;
const WINDOW_AFTER = 600;
export const MAX_EXCERPT_CHARS = 6_000;

/**
 * The parts of the page around the person's name, merged where they overlap. Only these go to the model:
 * fewer tokens, and an injected instruction elsewhere on the page never reaches it.
 */
export function excerptsAroundName(pageText: string, name: string): string[] {
  const original = pageText.replace(/\s+/g, " ").trim();
  const normalized = normalize(original);
  // Folding keeps one character per character for almost all text, so the excerpts keep the page's own spelling.
  const source = normalized.length === original.length ? original : normalized;
  const ranges = nameHits(normalized, name).map((at) => [Math.max(0, at - WINDOW_BEFORE), at + WINDOW_AFTER] as [number, number]);
  const merged: [number, number][] = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push(range);
  }
  const excerpts: string[] = [];
  let total = 0;
  for (const [start, end] of merged) {
    const piece = source.slice(start, end);
    if (total + piece.length > MAX_EXCERPT_CHARS) break;
    excerpts.push(piece);
    total += piece.length;
  }
  return excerpts;
}

export interface Proposal {
  found: boolean;
  category: string;
  role: string;
  title: string;
  date: string;
  evidence: string;
}

export interface ValidatedProposal {
  category: Category;
  role: Role;
  title: string;
  /** YYYY, YYYY-MM or YYYY-MM-DD, only when that year is on the page. */
  date: string | null;
  /** The words from the page that show the person's part, as the model quoted them (checked against the page). */
  evidence: string;
}

export type RejectReason =
  "not_found" | "evidence_not_on_page" | "name_not_in_evidence" | "invalid_category" | "role_not_allowed" | "title_not_on_page";

const MIN_EVIDENCE = 12;
const MAX_EVIDENCE = 400;
const DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;

/** Keeps a proposal only when every field is backed by the page; otherwise says which check failed. */
export function validateProposal(
  proposal: Proposal,
  pageText: string,
  name: string,
): { ok: true; value: ValidatedProposal } | { ok: false; reason: RejectReason } {
  if (!proposal.found) return { ok: false, reason: "not_found" };
  const page = normalize(pageText);

  const evidence = normalize(proposal.evidence ?? "");
  if (evidence.length < MIN_EVIDENCE || evidence.length > MAX_EVIDENCE || !page.includes(evidence)) {
    return { ok: false, reason: "evidence_not_on_page" };
  }
  if (nameHits(evidence, name).length === 0) return { ok: false, reason: "name_not_in_evidence" };

  if (!CATEGORIES.includes(proposal.category as Category)) return { ok: false, reason: "invalid_category" };
  const category = proposal.category as Category;
  if (!CATEGORY_RULES[category].roles.includes(proposal.role as Role)) return { ok: false, reason: "role_not_allowed" };

  const title = (proposal.title ?? "").replace(/\s+/g, " ").trim();
  if (title.length < 3 || title.length > LIMITS.title || !page.includes(normalize(title))) {
    return { ok: false, reason: "title_not_on_page" };
  }

  const rawDate = (proposal.date ?? "").trim();
  const date = DATE.test(rawDate) && page.includes(rawDate.slice(0, 4)) ? rawDate : null;

  const quote = proposal.evidence.replace(/\s+/g, " ").trim();
  return { ok: true, value: { category, role: proposal.role as Role, title, date, evidence: quote } };
}
