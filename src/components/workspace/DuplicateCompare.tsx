import type { DuplicateMatch } from "@/lib/dedupe/duplicates";
import type { Category, Contribution, ContributionUrl } from "@/lib/domain/types";
import { CategoryChip, SourceLinks } from "../ContributionCard";

interface Summary {
  title: string;
  category?: Category;
  firstPublishedAt: string | null;
  urls: ContributionUrl[];
}

export function Side({ label, item }: { label: string; item: Summary }) {
  return (
    <div className="bg-card border-line min-w-0 rounded-lg border p-3">
      <p className="text-muted text-xs font-semibold tracking-wide uppercase">{label}</p>
      <p className="mt-1 font-semibold break-words">{item.title}</p>
      <div className="text-muted mt-1 flex flex-wrap items-center gap-2 text-xs">
        {item.category ? <CategoryChip category={item.category} /> : null}
        <span>{item.firstPublishedAt ?? "No date"}</span>
      </div>
      <div className="mt-2">
        <SourceLinks contribution={item} />
      </div>
    </div>
  );
}

/** Puts the new item next to each possible duplicate, with dates and links, so the owner can decide. */
export function DuplicateCompare({
  incoming,
  matches,
  existing,
  renderActions,
}: {
  incoming: Summary;
  matches: DuplicateMatch[];
  existing: Contribution[];
  renderActions?: (target: Contribution) => React.ReactNode;
}) {
  const byId = new Map(existing.map((c) => [c.id, c]));
  return (
    <ul className="space-y-3">
      {matches.map((match) => {
        const target = byId.get(match.id);
        if (!target) return null;
        return (
          <li key={match.id} className="space-y-2">
            <p className="text-muted text-sm">{match.detail}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Side label="Already in your catalog" item={target} />
              <Side label="New" item={incoming} />
            </div>
            {renderActions ? <div className="flex flex-wrap gap-2">{renderActions(target)}</div> : null}
          </li>
        );
      })}
    </ul>
  );
}
