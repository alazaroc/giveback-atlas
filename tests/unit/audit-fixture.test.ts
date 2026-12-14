import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canonicalKey } from "@/lib/dedupe/canonical";
import { findDuplicates } from "@/lib/dedupe/duplicates";
import { reviewHints } from "@/lib/domain/hints";
import { CATEGORY_RULES } from "@/lib/domain/categories";
import { validateContribution } from "@/lib/domain/validate";
import type { Category } from "@/lib/domain/types";

/**
 * Acceptance test over the owner's private research CSV (git-ignored, spec C17).
 * Skipped in CI and for anyone without the file.
 */
const FIXTURE = new URL("../../docs/giveback_audit_2025_2026.csv", import.meta.url);

function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted && ch === '"' && text[i + 1] === '"') {
      field += '"';
      i += 1;
    } else if (ch === '"') {
      quoted = !quoted;
    } else if (!quoted && ch === ",") {
      row.push(field);
      field = "";
    } else if (!quoted && ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r" || quoted) {
      field += ch;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows;
  return body.filter((r) => r.length === header.length).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

describe.skipIf(!existsSync(FIXTURE))("owner audit fixture", () => {
  const rows = existsSync(FIXTURE) ? parseCsv(readFileSync(FIXTURE, "utf8")) : [];
  const included = rows.filter((r) => r.include_by_default === "True");

  it("every included row is a valid contribution under the category rules", () => {
    for (const row of included) {
      const category = row.category as Category;
      const rule = CATEGORY_RULES[category];
      const urls = [row.primary_url, ...row.additional_urls.split(/[;|\s]+/).filter(Boolean)].map((url, index) => ({
        url,
        kind: rule.defaultKind,
        isCanonical: index === 0,
      }));
      const errors = validateContribution({
        category,
        role: rule.defaultRole,
        title: row.title,
        description: "",
        firstPublishedAt: row.date || null,
        lastUpdatedAt: null,
        urls,
      });
      expect(errors, row.id).toEqual({});
    }
  });

  it("has no duplicate identities, so nothing is counted twice", () => {
    const keys = included.map((r) => canonicalKey(r.primary_url));
    expect(new Set(keys).size).toBe(keys.length);
    const comparable = included.map((r) => ({
      id: r.id,
      title: r.title,
      canonicalKey: canonicalKey(r.primary_url),
      firstPublishedAt: r.date,
      urls: [{ url: r.primary_url, kind: "article" as const, isCanonical: true }],
    }));
    for (const item of comparable) {
      const others = comparable.filter((o) => o.id !== item.id);
      const strong = findDuplicates(item, others).filter((m) => m.reason !== "similar_title");
      expect(strong, item.id).toEqual([]);
    }
  });

  it("flags the certification-focused articles the owner marked as not included by default", () => {
    const certRows = rows.filter((r) => /certif/i.test(r.notes) && r.category === "articles_resources");
    expect(certRows.length).toBeGreaterThan(0);
    for (const row of certRows) {
      expect(
        reviewHints({ title: row.title, description: "", category: "articles_resources" }).map((h) => h.code),
        row.id,
      ).toContain("certification");
    }
  });
});
