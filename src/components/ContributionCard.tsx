import { CATEGORY_LABELS, PROVENANCE_LABELS, ROLE_LABELS, URL_KIND_LABELS } from "@/content/en";
import type { Category, Contribution } from "@/lib/domain/types";
import { formatDate } from "@/lib/site";
import { CATEGORY_ICONS, Icon, URL_KIND_ICONS } from "./Icon";

export function CategoryChip({ category, compact = false }: { category: Category; compact?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{ color: `var(--cat-${category})`, backgroundColor: `var(--cat-${category}-soft)` }}
    >
      <Icon name={CATEGORY_ICONS[category]} className="h-3.5 w-3.5" />
      {compact ? null : CATEGORY_LABELS[category]}
    </span>
  );
}

function hostOf(url: string): string {
  if (url.startsWith("/")) return "demo resource";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Only http(s) and same-site links are rendered as anchors (spec R-PUB-3). */
export function SourceLinks({ contribution }: { contribution: Pick<Contribution, "urls" | "title"> }) {
  const links = contribution.urls.filter((u) => u.url.startsWith("/") || /^https?:\/\//i.test(u.url));
  return (
    <ul className="flex flex-wrap gap-2" aria-label={`Links for ${contribution.title}`}>
      {links.map((u) => (
        <li key={u.url}>
          <a
            href={u.url}
            target={u.url.startsWith("/") ? undefined : "_blank"}
            rel="noopener noreferrer nofollow ugc"
            data-resource={u.kind}
            className="border-line bg-card text-ink hover:border-accent hover:text-accent-strong inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium"
          >
            <Icon name={URL_KIND_ICONS[u.kind]} />
            <span>{URL_KIND_LABELS[u.kind]}</span>
            <span className="text-muted">· {hostOf(u.url)}</span>
            {u.url.startsWith("/") ? null : <Icon name="external" className="text-muted h-3.5 w-3.5" />}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function ContributionCard({
  contribution,
  showProvenance = false,
  headingLevel = 3,
}: {
  contribution: Contribution;
  showProvenance?: boolean;
  headingLevel?: 2 | 3 | 4;
}) {
  const Heading = `h${headingLevel}` as "h3";
  return (
    <article
      id={`c-${contribution.id}`}
      className="border-line bg-card scroll-mt-24 rounded-2xl border p-5 shadow-[0_1px_0_rgba(30,42,47,0.04)]"
    >
      <div className="text-muted flex flex-wrap items-center gap-2 text-sm">
        <CategoryChip category={contribution.category} />
        <span>{ROLE_LABELS[contribution.role]}</span>
        {contribution.firstPublishedAt ? (
          <>
            <span aria-hidden>·</span>
            <time dateTime={contribution.firstPublishedAt}>{formatDate(contribution.firstPublishedAt)}</time>
          </>
        ) : null}
        {contribution.lastUpdatedAt ? <span className="text-xs">(updated {formatDate(contribution.lastUpdatedAt)})</span> : null}
        {showProvenance ? <span className="ml-auto text-xs">{PROVENANCE_LABELS[contribution.provenance]}</span> : null}
      </div>
      <Heading className="text-ink mt-3 font-serif text-xl leading-snug font-semibold">{contribution.title}</Heading>
      {contribution.description ? <p className="text-ink/85 mt-2 text-[15px]">{contribution.description}</p> : null}
      <div className="mt-4">
        <SourceLinks contribution={contribution} />
      </div>
    </article>
  );
}
