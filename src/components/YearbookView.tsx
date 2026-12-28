import { CATEGORY_LABELS } from "@/content/en";
import { activityDate, belongsToYear, highlightIds, isPublicContribution, primaryUrl, visibleCounts } from "@/lib/domain/publication";
import { dateSpan } from "@/lib/site";
import type { Category, Contribution, Profile, Yearbook } from "@/lib/domain/types";
import { CategoryChip, ContributionCard } from "./ContributionCard";

/** The annual narrative: highlights with source links, story, thanks and optional counts. */
export function YearbookView({
  profile,
  yearbook,
  contributions,
}: {
  profile: Pick<Profile, "displayName">;
  yearbook: Yearbook;
  contributions: Contribution[];
}) {
  const byId = new Map(contributions.map((c) => [c.id, c]));
  const isShown = (c: Contribution | undefined): c is Contribution => !!c && c.editorialStatus === "approved" && c.visibility === "visible";
  const featured = highlightIds(yearbook, contributions)
    .map((id) => byId.get(id))
    .filter(isShown);
  const shownIds = new Set(featured.map((c) => c.id));
  // The highlights tell the story; the rest of the year stays one click away, each with its original link.
  const rest = contributions
    .filter((c) => isPublicContribution(c) && belongsToYear(c, yearbook.year) && !shownIds.has(c.id))
    .sort((a, b) => (activityDate(b) ?? "").localeCompare(activityDate(a) ?? ""));
  const counts = Object.entries(visibleCounts(contributions, yearbook.countVisibility, yearbook.year)) as [Category, number][];

  return (
    <div>
      <header className="text-center">
        <p className="text-accent-strong text-sm font-semibold tracking-wider uppercase">{profile.displayName} · My Year of Giving Back</p>
        <h1 className="mx-auto mt-3 max-w-3xl font-serif text-4xl leading-tight font-semibold sm:text-6xl">
          {yearbook.headline || `What I shared in ${yearbook.year}`}
        </h1>
      </header>

      {yearbook.narrative ? (
        <section className="mx-auto mt-8 max-w-2xl" aria-label="Story">
          <p className="text-ink/90 font-serif text-xl leading-relaxed whitespace-pre-line">{yearbook.narrative}</p>
        </section>
      ) : null}

      {featured.length > 0 ? (
        <section className="mt-12" aria-labelledby="featured">
          <h2 id="featured" className="mb-4 text-center font-serif text-2xl font-semibold">
            Highlights
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {featured.map((c) => (
              <ContributionCard key={c.id} contribution={c} headingLevel={3} />
            ))}
          </div>
        </section>
      ) : null}

      {rest.length > 0 ? (
        <section className="mt-12" aria-labelledby="everything">
          <h2 id="everything" className="mb-4 text-center font-serif text-2xl font-semibold">
            {shownIds.size ? `Everything else I shared in ${yearbook.year}` : `What I shared in ${yearbook.year}`}
          </h2>
          <ul className="divide-line border-line bg-card divide-y rounded-2xl border">
            {rest.map((c) => {
              const url = primaryUrl(c);
              const dates = dateSpan(c);
              return (
                <li
                  key={c.id}
                  className="grid grid-cols-[2.25rem_minmax(0,1fr)] items-start gap-x-3 gap-y-0.5 px-4 py-3 sm:grid-cols-[2.25rem_minmax(0,1fr)_auto] sm:gap-x-6"
                >
                  <span className="flex h-6 items-center">
                    <CategoryChip category={c.category} compact github={c.sourcePlatform === "github"} />
                  </span>
                  {url ? (
                    <a href={url} target="_blank" rel="noopener noreferrer" className="min-w-0 font-medium break-words hover:underline">
                      {c.title} <span aria-hidden>↗</span>
                    </a>
                  ) : (
                    <span className="min-w-0 font-medium break-words">{c.title}</span>
                  )}
                  {dates ? (
                    <span
                      className="text-muted col-start-2 text-sm sm:col-start-3 sm:row-start-1 sm:text-right sm:whitespace-nowrap"
                      data-date
                    >
                      {dates}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {counts.length > 0 ? (
        <section className="mt-12 text-center" aria-labelledby="numbers">
          <h2 id="numbers" className="text-muted text-sm font-semibold tracking-wider uppercase">
            In numbers, if you like them
          </h2>
          <ul className="mt-3 flex flex-wrap justify-center gap-3">
            {counts.map(([category, value]) => (
              <li key={category} className="border-line bg-card rounded-full border px-4 py-2 text-sm">
                <span className="font-semibold">{value}</span> {CATEGORY_LABELS[category].toLowerCase()}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {yearbook.acknowledgments ? (
        <section className="border-line bg-paper-2 mx-auto mt-12 max-w-2xl rounded-3xl border p-6 text-center" aria-labelledby="thanks">
          <h2 id="thanks" className="font-serif text-2xl font-semibold">
            Thank you
          </h2>
          <p className="text-ink/85 mt-2">{yearbook.acknowledgments}</p>
        </section>
      ) : null}
    </div>
  );
}
