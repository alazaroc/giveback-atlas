import { CATEGORY_LABELS } from "@/content/en";
import { isPublicContribution, yearOf } from "@/lib/domain/publication";
import type { Contribution } from "@/lib/domain/types";
import { formatDate } from "@/lib/site";

const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

interface Row {
  year: number;
  months: Contribution[][];
  yearOnly: Contribution[];
}

/** Rows of 12 months per year; items known only by year go to the end of their row. No counts, no totals. */
export function buildTimeline(contributions: Contribution[]): Row[] {
  const rows = new Map<number, Row>();
  for (const c of contributions.filter(isPublicContribution)) {
    const year = yearOf(c);
    if (year === null) continue;
    const row = rows.get(year) ?? { year, months: Array.from({ length: 12 }, () => []), yearOnly: [] };
    const month = c.firstPublishedAt && c.firstPublishedAt.length >= 7 ? Number(c.firstPublishedAt.slice(5, 7)) - 1 : -1;
    (month >= 0 ? row.months[month] : row.yearOnly).push(c);
    rows.set(year, row);
  }
  return [...rows.values()].sort((a, b) => b.year - a.year);
}

function Dot({ c, size, linkBase }: { c: Contribution; size: "sm" | "md"; linkBase: string }) {
  const label = `${c.title} · ${CATEGORY_LABELS[c.category]}${c.firstPublishedAt ? ` · ${formatDate(c.firstPublishedAt)}` : ""}`;
  return (
    <a
      href={`${linkBase}#c-${c.id}`}
      title={label}
      aria-label={label}
      className={`ring-card block rounded-full ring-2 transition-transform hover:scale-125 focus-visible:scale-125 ${size === "md" ? "h-3.5 w-3.5" : "h-2.5 w-2.5"}`}
      style={{ backgroundColor: `var(--cat-${c.category})` }}
    />
  );
}

/** A visual timeline of what was shared, month by month. Each dot links to its contribution. */
export function Timeline({
  contributions,
  size = "md",
  maxYears,
  linkBase = "",
}: {
  contributions: Contribution[];
  size?: "sm" | "md";
  maxYears?: number;
  /** Page the dots link to; empty for the current page. */
  linkBase?: string;
}) {
  const rows = buildTimeline(contributions).slice(0, maxYears);
  if (rows.length === 0) return null;
  return (
    <figure className="border-line bg-card rounded-2xl border p-4" aria-label="Timeline of contributions by month">
      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.year} className="grid grid-cols-[3rem_1fr] items-end gap-2">
            <span className="text-muted font-serif text-sm font-semibold">{row.year}</span>
            <div className="grid grid-cols-12 gap-1">
              {row.months.map((items, month) => (
                <div key={month} className="flex flex-col items-center justify-end gap-1">
                  <div className="flex min-h-4 flex-col-reverse items-center gap-1">
                    {items.map((c) => (
                      <Dot key={c.id} c={c} size={size} linkBase={linkBase} />
                    ))}
                  </div>
                  <span className="text-muted text-[10px]" aria-hidden>
                    {MONTHS[month]}
                  </span>
                </div>
              ))}
            </div>
            {row.yearOnly.length > 0 ? (
              <div className="text-muted col-start-2 flex flex-wrap items-center gap-1 text-[11px]">
                <span>Sometime in {row.year}:</span>
                {row.yearOnly.map((c) => (
                  <Dot key={c.id} c={c} size={size} linkBase={linkBase} />
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <figcaption className="text-muted mt-3 text-xs">
        Each dot is one contribution, colored by category. Select it to jump to the item.
      </figcaption>
    </figure>
  );
}
