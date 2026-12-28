import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { BackendPaused } from "@/components/BackendPaused";
import { CategoryChip, ContributionCard } from "@/components/ContributionCard";
import { Icon } from "@/components/Icon";
import { CATEGORY_LABELS, DISCOVER } from "@/content/en";
import { DEMO_PROFILE, DEMO_SLUG } from "@/content/demo";
import { anonClient, isBackendConfigured } from "@/lib/backend/server";
import { CONTRIBUTION_SELECT, toContribution, type ContributionRow } from "@/lib/backend/rows";
import {
  countryCounts,
  dailyPeople,
  parseDiscoverQuery,
  periodYears,
  searchDiscover,
  type DiscoverItem,
  type DiscoverPerson,
  type DiscoverQuery,
} from "@/lib/discover/search";
import { CATEGORIES } from "@/lib/domain/types";
import { COUNTRY_NAMES } from "@/lib/geo/countries.generated";
import { MAP_HEIGHT, MAP_WIDTH, worldShapes } from "@/lib/geo/worldMap";

export const metadata: Metadata = {
  title: "Discover people who give back",
  description: "An opt-in directory and map of Giveback Profiles. Find people who share projects, articles, talks and events.",
  alternates: { canonical: "/discover" },
};

type Search = { q?: string; category?: string; country?: string; view?: string; page?: string; period?: string };

const NOT_SHARED = "__";
const MAX_PEOPLE = 500;
const MAX_ITEMS = 1000;
const PAGE_SIZE = 24;

interface PersonRow {
  owner_id: string;
  slug: string;
  display_name: string;
  bio: string | null;
  country: string | null;
}

/** Only published profiles whose owner opted in to Discover (RLS also hides drafts and hidden items). */
async function loadDirectory(): Promise<{ people: DiscoverPerson[]; items: DiscoverItem[] } | "unavailable"> {
  if (!isBackendConfigured()) return { people: [], items: [] };
  const db = anonClient();
  const { data, error } = await db
    .from("profiles")
    .select("owner_id, slug, display_name, bio, country")
    .eq("is_published", true)
    .eq("discoverable", true)
    .eq("is_demo", false)
    .order("published_at", { ascending: false })
    .limit(MAX_PEOPLE);
  if (error) {
    console.error("discover query failed", error.code, error.message);
    return "unavailable";
  }
  const people = ((data ?? []) as PersonRow[]).map((p) => ({
    ownerId: p.owner_id,
    slug: p.slug,
    displayName: p.display_name,
    bio: p.bio ?? "",
    country: p.country,
  }));
  if (people.length === 0) return { people, items: [] };

  const contributions = await db
    .from("contributions")
    .select(`owner_id, ${CONTRIBUTION_SELECT}`)
    .in(
      "owner_id",
      people.map((p) => p.ownerId),
    )
    .limit(MAX_ITEMS);
  if (contributions.error) {
    console.error("discover contributions query failed", contributions.error.code, contributions.error.message);
    return { people, items: [] };
  }
  const items = ((contributions.data ?? []) as ContributionRow[]).map((row) => ({ ...toContribution(row), ownerId: row.owner_id! }));
  return { people, items };
}

/** Every filter lives in the URL, so any filtered view can be shared. */
function href(current: DiscoverQuery, change: Partial<DiscoverQuery>) {
  // Any change other than the page itself starts again at the first page.
  const next = { ...current, page: 1, ...change };
  const params = new URLSearchParams();
  if (next.view !== "contributions") params.set("view", next.view);
  if (next.country) params.set("country", next.country);
  if (next.category) params.set("category", next.category);
  if (next.q) params.set("q", next.q);
  if (next.period !== "recent") params.set("period", String(next.period));
  if (next.page > 1) params.set("page", String(next.page));
  const query = params.toString();
  return `/discover${query ? `?${query}` : ""}`;
}

function PersonCard({ person }: { person: DiscoverPerson }) {
  return (
    <Link href={`/u/${person.slug}`} className="border-line bg-card hover:border-accent block h-full rounded-2xl border p-5">
      <p className="font-semibold">{person.displayName}</p>
      {person.bio ? <p className="text-ink/80 mt-1 line-clamp-3 text-sm">{person.bio}</p> : null}
      <p className="text-accent-strong mt-3 text-sm font-semibold">See their Giveback Profile →</p>
    </Link>
  );
}

function NoResults({ query }: { query: DiscoverQuery }) {
  return (
    <div className="border-line mt-6 rounded-3xl border border-dashed p-6 text-center sm:p-8" aria-live="polite">
      <h2 className="font-serif text-2xl font-semibold">{DISCOVER.noResults}</h2>
      <p className="text-ink/85 mx-auto mt-2 max-w-xl">{DISCOVER.noResultsBody}</p>
      {query.period !== "all" ? (
        <Link scroll={false} href={href(query, { period: "all" })} className="text-accent-strong mt-4 inline-block font-semibold underline">
          {DISCOVER.periodAllLink}
        </Link>
      ) : (
        <Link href="/discover" className="text-accent-strong mt-4 inline-block font-semibold underline">
          See everyone in Discover
        </Link>
      )}
    </div>
  );
}

function ExampleCard() {
  return (
    <Link href={`/u/${DEMO_SLUG}`} className="border-ink/20 bg-paper-2 hover:border-accent block rounded-2xl border border-dashed p-5">
      <p className="text-muted text-xs font-semibold tracking-wider uppercase">{DISCOVER.exampleLabel}</p>
      <p className="mt-1 font-semibold">{DEMO_PROFILE.displayName}</p>
      <p className="text-ink/80 mt-1 line-clamp-2 text-sm">{DEMO_PROFILE.bio}</p>
      <p className="text-accent-strong mt-3 text-sm font-semibold">See the example →</p>
    </Link>
  );
}

function WorldMap({ lit, query }: { lit: Set<string>; query?: DiscoverQuery }) {
  return (
    <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} role="img" aria-labelledby="map-title" className="h-auto w-full">
      <title id="map-title">{lit.size ? `World map with ${lit.size} highlighted countries` : "World map"}</title>
      {worldShapes().map((shape, index) => {
        const isLit = !!shape.code && lit.has(shape.code);
        const path = (
          <path
            key={`${shape.code ?? "x"}-${index}`}
            d={shape.path}
            className={
              isLit
                ? query?.country === shape.code
                  ? "fill-ink stroke-card"
                  : "fill-accent hover:fill-accent-strong stroke-card"
                : "fill-paper-2 stroke-card"
            }
            strokeWidth={0.6}
          >
            {shape.code && COUNTRY_NAMES[shape.code] ? <title>{COUNTRY_NAMES[shape.code]}</title> : null}
          </path>
        );
        return isLit && query ? (
          <a
            key={`a-${shape.code}-${index}`}
            href={href(query, { view: "people", country: query.country === shape.code ? null : shape.code })}
            aria-label={`People in ${COUNTRY_NAMES[shape.code!]}`}
            aria-current={query.country === shape.code ? "true" : undefined}
            className="cursor-pointer"
          >
            {path}
          </a>
        ) : (
          path
        );
      })}
    </svg>
  );
}

export default async function DiscoverPage({ searchParams }: { searchParams: Promise<Search> }) {
  const directory = await loadDirectory();
  if (directory === "unavailable") return <BackendPaused />;
  const query = parseDiscoverQuery(await searchParams);
  const result = searchDiscover(directory.people, directory.items, query);
  const filtering = !!(query.q || query.category || query.country || query.period !== "recent");
  const total = directory.people.length;
  const countries = countryCounts(directory.people);
  const mapPeople = query.country ? searchDiscover(directory.people, directory.items, { ...query, country: null }).people : result.people;
  const lit = new Set(mapPeople.map((p) => p.country).filter((c): c is string => !!c && !!COUNTRY_NAMES[c]));
  const isPeople = query.view === "people";

  const day = new Date().toISOString().slice(0, 10);
  const items = result.items;
  const years = periodYears(directory.items);
  const periodText =
    query.period === "recent" ? "from the last 12 months" : query.period === "all" ? "from every year" : `from ${query.period}`;
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const page = Math.min(query.page, pages);
  const pageItems = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const byCountry = new Map<string, DiscoverPerson[]>();
  for (const p of dailyPeople(result.people, day)) {
    const key = !query.country && p.country && COUNTRY_NAMES[p.country] ? p.country : NOT_SHARED;
    byCountry.set(key, [...(byCountry.get(key) ?? []), p]);
  }
  const groups = query.country
    ? []
    : [...byCountry.entries()].sort(([a], [b]) =>
        a === NOT_SHARED ? 1 : b === NOT_SHARED ? -1 : COUNTRY_NAMES[a].localeCompare(COUNTRY_NAMES[b], "en"),
      );

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <p className="text-accent-strong text-sm font-semibold tracking-wider uppercase">{DISCOVER.eyebrow}</p>
      <h1 className="mt-2 font-serif text-4xl font-semibold sm:text-5xl">{DISCOVER.heading}</h1>
      <p className="text-ink/85 mt-4 max-w-2xl text-lg">{DISCOVER.lead}</p>

      {total > 0 ? (
        <Form
          scroll={false}
          replace
          action="/discover"
          role="search"
          className={`border-line bg-card mt-8 grid gap-3 rounded-2xl border p-4 ${
            isPeople ? "sm:grid-cols-[1fr_auto_auto_auto]" : "sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto_auto]"
          }`}
        >
          {isPeople ? <input type="hidden" name="view" value="people" /> : null}
          <label className="border-line bg-paper flex items-center gap-2 rounded-lg border px-3">
            <Icon name="search" className="text-muted h-4 w-4" />
            <span className="sr-only">{DISCOVER.searchLabel}</span>
            <input
              name="q"
              defaultValue={query.q}
              placeholder={DISCOVER.searchPlaceholder}
              className="min-h-11 w-full bg-transparent outline-none"
            />
          </label>
          <label htmlFor="discover-category" className="sr-only">
            Category
          </label>
          <select
            id="discover-category"
            name="category"
            defaultValue={query.category ?? ""}
            className="border-line bg-paper min-h-11 rounded-lg border px-3"
          >
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
          <label htmlFor="discover-country" className="sr-only">
            {DISCOVER.countryLabel}
          </label>
          <select
            id="discover-country"
            name="country"
            defaultValue={query.country ?? ""}
            className="border-line bg-paper min-h-11 cursor-pointer rounded-lg border px-3"
          >
            <option value="">{DISCOVER.allCountries}</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} ({c.count})
              </option>
            ))}
          </select>
          {!isPeople ? (
            <>
              <label htmlFor="discover-period" className="sr-only">
                {DISCOVER.periodLabel}
              </label>
              <select
                id="discover-period"
                name="period"
                defaultValue={String(query.period)}
                className="border-line bg-paper min-h-11 cursor-pointer rounded-lg border px-3"
              >
                <option value="recent">{DISCOVER.periodRecent}</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
                <option value="all">{DISCOVER.periodAll}</option>
              </select>
            </>
          ) : null}
          <button className="bg-ink text-paper hover:bg-ink/90 min-h-11 cursor-pointer rounded-lg px-5 font-semibold">Search</button>
        </Form>
      ) : null}

      {result.categories.length > 0 || filtering ? (
        <nav aria-label="Filters" className="mt-4 flex flex-wrap items-center gap-2">
          {query.country ? (
            <Link
              scroll={false}
              href={href(query, { country: null })}
              aria-label={`${DISCOVER.clearCountry}: ${COUNTRY_NAMES[query.country]}`}
              className="bg-ink text-paper inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-semibold"
            >
              {COUNTRY_NAMES[query.country]} <span aria-hidden>×</span>
            </Link>
          ) : null}
          {result.categories.map((c) => (
            <Link
              key={c}
              scroll={false}
              href={href(query, { category: query.category === c ? null : c })}
              aria-current={query.category === c ? "true" : undefined}
              className={`cursor-pointer rounded-full ${query.category === c ? "ring-ink ring-2" : ""}`}
            >
              <CategoryChip category={c} />
            </Link>
          ))}
          {filtering ? (
            <Link
              scroll={false}
              href={isPeople ? "/discover?view=people" : "/discover"}
              className="text-muted inline-flex min-h-11 cursor-pointer items-center px-2 text-sm underline"
            >
              Clear filters
            </Link>
          ) : null}
        </nav>
      ) : null}

      {total > 0 ? (
        <nav aria-label={DISCOVER.tabsLabel} className="border-line mt-6 flex gap-2 border-b">
          {(
            [
              ["contributions", DISCOVER.contributionsHeading, result.items.length],
              ["people", DISCOVER.peopleHeading, result.people.length],
            ] as const
          ).map(([view, label, count]) => (
            <Link
              key={view}
              scroll={false}
              href={href(query, { view })}
              aria-current={query.view === view ? "page" : undefined}
              className={`-mb-px inline-flex min-h-11 cursor-pointer items-center border-b-2 px-4 font-semibold ${
                query.view === view ? "border-accent-strong text-ink" : "text-muted hover:text-ink border-transparent"
              }`}
            >
              {label} ({count})
            </Link>
          ))}
        </nav>
      ) : null}

      {total === 0 ? (
        <section className="border-line mt-8 rounded-3xl border border-dashed p-6 sm:p-8">
          <WorldMap lit={lit} />
          <h2 className="mt-6 font-serif text-2xl font-semibold">{DISCOVER.empty}</h2>
          <p className="text-ink/85 mt-2 max-w-2xl">{DISCOVER.emptyBody}</p>
          <div className="mt-5 max-w-sm">
            <ExampleCard />
          </div>
        </section>
      ) : null}

      {total > 0 && !isPeople ? (
        result.items.length > 0 ? (
          <section className="mt-6" aria-label={DISCOVER.contributionsHeading}>
            <p className="text-muted text-sm" aria-live="polite">
              Newest first, {periodText}. Showing {(page - 1) * PAGE_SIZE + 1}–{(page - 1) * PAGE_SIZE + pageItems.length} of {items.length}
              .
            </p>
            <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {pageItems.map((c) => (
                <li key={c.id} className="flex min-w-0 flex-col gap-2">
                  <ContributionCard contribution={c} headingLevel={3} />
                  <Link href={`/u/${c.person.slug}`} className="text-muted hover:text-ink px-1 text-sm">
                    Shared by <span className="font-semibold">{c.person.displayName}</span> →
                  </Link>
                </li>
              ))}
            </ul>
            {pages > 1 ? (
              <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-3">
                {page > 1 ? (
                  <Link
                    scroll={false}
                    href={href(query, { page: page - 1 })}
                    className="border-line bg-card hover:border-ink inline-flex min-h-11 cursor-pointer items-center rounded-lg border px-4 font-semibold"
                  >
                    ← Previous
                  </Link>
                ) : (
                  <span />
                )}
                <span className="text-muted text-sm">
                  Page {page} of {pages}
                </span>
                {page < pages ? (
                  <Link
                    scroll={false}
                    href={href(query, { page: page + 1 })}
                    className="border-line bg-card hover:border-ink inline-flex min-h-11 cursor-pointer items-center rounded-lg border px-4 font-semibold"
                  >
                    Next →
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            ) : null}
          </section>
        ) : (
          <NoResults query={query} />
        )
      ) : null}

      {total > 0 && isPeople ? (
        <section className="mt-6" aria-label={DISCOVER.peopleHeading}>
          <figure className="border-line bg-card overflow-hidden rounded-3xl border p-3 sm:p-6">
            <WorldMap lit={lit} query={query} />
            <figcaption className="text-muted mt-3 text-center text-sm">{DISCOVER.caption}</figcaption>
          </figure>
          {result.people.length === 0 ? (
            <NoResults query={query} />
          ) : query.country ? (
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[...byCountry.values()].flat().map((person) => (
                <li key={person.slug}>
                  <PersonCard person={person} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-8 space-y-10">
              {groups.map(([code, list]) => (
                <section key={code} aria-labelledby={`h-${code}`}>
                  <h2 id={`h-${code}`} className="flex items-center gap-4 font-serif text-xl font-semibold">
                    {code === NOT_SHARED ? DISCOVER.notShared : COUNTRY_NAMES[code]}
                    <span className="bg-line h-px flex-1" aria-hidden />
                  </h2>
                  <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {list.map((person) => (
                      <li key={person.slug}>
                        <PersonCard person={person} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </section>
      ) : null}

      <div className="border-line bg-paper-2 mt-12 rounded-3xl border p-6 text-center">
        <p className="font-serif text-2xl font-semibold">{DISCOVER.ctaHeading}</p>
        <p className="text-ink/85 mt-2">{DISCOVER.ctaBody}</p>
        <Link
          href="/try"
          className="bg-accent hover:bg-accent-strong mt-4 inline-flex min-h-11 items-center rounded-xl px-5 font-semibold text-white"
        >
          Create your Giveback Profile
        </Link>
      </div>
    </div>
  );
}
