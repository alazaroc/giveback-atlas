import { CATEGORY_LABELS, LINK_HEALTH, PROVENANCE_LABELS, ROLE_LABELS, URL_KIND_LABELS } from "@/content/en";
import type { Category, Contribution } from "@/lib/domain/types";
import { linkHealthLabel } from "@/lib/links/linkHealth";
import { dateSpan } from "@/lib/site";
import { CATEGORY_ICONS, Icon, URL_KIND_ICONS } from "./Icon";

/** GitHub's mark, so code from GitHub is recognizable at a glance. */
export function GithubMark({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

export function CategoryChip({ category, compact = false, github = false }: { category: Category; compact?: boolean; github?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{ color: `var(--cat-${category})`, backgroundColor: `var(--cat-${category}-soft)` }}
    >
      {github ? <GithubMark /> : <Icon name={CATEGORY_ICONS[category]} className="h-3.5 w-3.5" />}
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

function LinkHealth({ health }: { health: ReturnType<typeof linkHealthLabel> }) {
  if (!health) return null;
  if (health.kind === "ok") {
    return (
      <span title={LINK_HEALTH.ok(health.date)} className="text-accent-strong inline-flex" data-link-health="ok">
        <Icon name="check" className="h-3.5 w-3.5" />
        <span className="sr-only">{LINK_HEALTH.ok(health.date)}</span>
      </span>
    );
  }
  return (
    <span title={LINK_HEALTH.broken(health.date)} className="text-muted text-xs italic" data-link-health="broken">
      {LINK_HEALTH.brokenShort}
    </span>
  );
}

/** Only http(s) and same-site links are rendered as anchors (spec R-PUB-3). */
export function SourceLinks({ contribution }: { contribution: Pick<Contribution, "urls" | "title"> }) {
  const links = contribution.urls.filter((u) => u.url.startsWith("/") || /^https?:\/\//i.test(u.url));
  const now = new Date();
  return (
    <ul className="flex flex-wrap gap-2" aria-label={`Links for ${contribution.title}`}>
      {links.map((u) => (
        <li key={u.url} className="max-w-full min-w-0">
          <a
            href={u.url}
            target={u.url.startsWith("/") ? undefined : "_blank"}
            rel="noopener noreferrer nofollow ugc"
            data-resource={u.kind}
            className="border-line bg-card text-ink hover:border-accent hover:text-accent-strong inline-flex min-h-9 max-w-full min-w-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium"
          >
            {/github\.com/i.test(u.url) ? <GithubMark className="h-4 w-4" /> : <Icon name={URL_KIND_ICONS[u.kind]} />}
            <span className="shrink-0">{URL_KIND_LABELS[u.kind]}</span>
            <span className="text-muted min-w-0 truncate">· {hostOf(u.url)}</span>
            {u.url.startsWith("/") ? null : <Icon name="external" className="text-muted h-3.5 w-3.5" />}
            <LinkHealth health={linkHealthLabel(u, now)} />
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
      className="border-line bg-card min-w-0 scroll-mt-24 rounded-2xl border p-5 shadow-[0_1px_0_rgba(30,42,47,0.04)]"
    >
      <Heading className="text-ink font-serif text-xl leading-snug font-semibold">{contribution.title}</Heading>
      <div className="text-muted mt-3 flex flex-wrap items-center gap-2 text-sm">
        <CategoryChip category={contribution.category} github={contribution.sourcePlatform === "github"} />
        <span>{ROLE_LABELS[contribution.role]}</span>
        {dateSpan(contribution) ? (
          <>
            <span aria-hidden>·</span>
            <span>{dateSpan(contribution)}</span>
          </>
        ) : null}
        {showProvenance ? <span className="ml-auto text-xs">{PROVENANCE_LABELS[contribution.provenance]}</span> : null}
      </div>
      {contribution.description ? <p className="text-ink/85 mt-2 text-[15px]">{contribution.description}</p> : null}
      <div className="mt-4">
        <SourceLinks contribution={contribution} />
      </div>
    </article>
  );
}
