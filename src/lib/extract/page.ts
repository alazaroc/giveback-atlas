import { toPlainText } from "@/lib/net/sanitize";

/**
 * Turns a fetched HTML page into the text the extractor reads: a few lines the page itself declares
 * (its title and its schema.org data, where event sites keep the real title, date and people) followed by
 * the visible text. Everything here comes from the page, so the evidence checks can rely on it.
 */
const PAGE_TEXT_LIMIT = 150_000;
const LINE_LIMIT = 300;
const MAX_LD_BLOCKS = 10;

const LD_TYPES = new Set([
  "Event",
  "EducationEvent",
  "SocialEvent",
  "Article",
  "BlogPosting",
  "TechArticle",
  "VideoObject",
  "SoftwareSourceCode",
  "SoftwareApplication",
  "CreativeWork",
]);
const PEOPLE_KEYS = ["author", "organizer", "performer", "creator", "contributor"] as const;

function meta(html: string, property: string): string {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]*content=["']([^"']*)["']`, "i");
  return toPlainText(html.match(re)?.[1] ?? "", LINE_LIMIT);
}

function namesOf(value: unknown): string[] {
  const list = Array.isArray(value) ? value : [value];
  return list
    .map((v) => (typeof v === "string" ? v : v && typeof v === "object" ? (v as { name?: unknown }).name : undefined))
    .filter((n): n is string => typeof n === "string")
    .map((n) => toPlainText(n, 120));
}

function ldNodes(html: string): Record<string, unknown>[] {
  const blocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].slice(0, MAX_LD_BLOCKS);
  const nodes: Record<string, unknown>[] = [];
  for (const [, raw] of blocks) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of list) {
        const graph = (item as { "@graph"?: unknown })?.["@graph"];
        for (const node of Array.isArray(graph) ? graph : [item])
          if (node && typeof node === "object") nodes.push(node as Record<string, unknown>);
      }
    } catch {
      // A broken block is skipped; the visible text still counts.
    }
  }
  return nodes;
}

function ldLines(node: Record<string, unknown>): string[] {
  const types = ([] as unknown[]).concat(node["@type"]).filter((t): t is string => typeof t === "string");
  if (!types.some((t) => LD_TYPES.has(t))) return [];
  const lines: string[] = [];
  const name = toPlainText(node.name ?? node.headline, LINE_LIMIT);
  if (name) lines.push(`${types[0]}: ${name}.`);
  const date = [node.startDate, node.datePublished, node.dateCreated].find((d): d is string => typeof d === "string");
  if (date && /^\d{4}-\d{2}-\d{2}/.test(date)) lines.push(`Date: ${date.slice(0, 10)}.`);
  for (const key of PEOPLE_KEYS) {
    const names = namesOf(node[key]);
    if (names.length) lines.push(`${key[0].toUpperCase()}${key.slice(1)}: ${names.join(", ")}.`);
  }
  return lines;
}

export interface ReadablePage {
  /** What the page declares about itself, always shown to the model. */
  header: string;
  /** The header followed by the visible text: what the evidence checks run against. */
  text: string;
}

export function readablePage(html: string): ReadablePage {
  const title = meta(html, "og:title") || toPlainText(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "", LINE_LIMIT);
  const header = [title ? `Page title: ${title}.` : "", ...ldNodes(html).flatMap(ldLines)].filter(Boolean).join(" ");
  return { header, text: toPlainText(`${header} ${html}`, PAGE_TEXT_LIMIT) };
}
