import { CATEGORY_LABELS } from "@/content/en";
import { visibleCounts } from "@/lib/domain/publication";
import type { Category, Contribution, Profile, Yearbook } from "@/lib/domain/types";
import { ContributionCard } from "./ContributionCard";
import { Icon } from "./Icon";

/** The annual narrative: favorite, featured items with source links, story, thanks and optional counts. */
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
  const favorite = yearbook.favoriteId ? byId.get(yearbook.favoriteId) : undefined;
  const featured = yearbook.featuredIds
    .filter((id) => id !== yearbook.favoriteId)
    .map((id) => byId.get(id))
    .filter(isShown);
  const counts = Object.entries(visibleCounts(contributions, yearbook.countVisibility, yearbook.year)) as [Category, number][];

  return (
    <div>
      <header className="text-center">
        <p className="text-accent-strong text-sm font-semibold tracking-wider uppercase">{profile.displayName} · My Year of Giving Back</p>
        <h1 className="mx-auto mt-3 max-w-3xl font-serif text-4xl leading-tight font-semibold sm:text-6xl">
          {yearbook.headline || `What I shared in ${yearbook.year}`}
        </h1>
        <p className="text-accent/25 mt-3 font-serif text-6xl font-semibold sm:text-8xl" aria-hidden>
          {yearbook.year}
        </p>
      </header>

      {yearbook.narrative ? (
        <section className="mx-auto mt-8 max-w-2xl" aria-label="Story">
          <p className="text-ink/90 font-serif text-xl leading-relaxed whitespace-pre-line">{yearbook.narrative}</p>
        </section>
      ) : null}

      {isShown(favorite) ? (
        <section className="mx-auto mt-12 max-w-3xl" aria-labelledby="favorite">
          <h2 id="favorite" className="text-accent-strong mb-3 flex items-center gap-2 text-sm font-semibold tracking-wider uppercase">
            <Icon name="heart" /> My favorite
          </h2>
          <div className="bg-accent-soft rounded-3xl p-2">
            <ContributionCard contribution={favorite} headingLevel={3} />
          </div>
        </section>
      ) : null}

      {featured.length > 0 ? (
        <section className="mt-12" aria-labelledby="featured">
          <h2 id="featured" className="mb-4 text-center font-serif text-2xl font-semibold">
            Also this year
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {featured.map((c) => (
              <ContributionCard key={c.id} contribution={c} headingLevel={3} />
            ))}
          </div>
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
