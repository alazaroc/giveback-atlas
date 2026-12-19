import type { Metadata } from "next";
import Link from "next/link";
import { BackendPaused } from "@/components/BackendPaused";
import { CategoryChip, ContributionCard } from "@/components/ContributionCard";
import { Icon } from "@/components/Icon";
import { CATEGORY_LABELS, DISCOVER } from "@/content/en";
import { DEMO_PROFILE, DEMO_SLUG } from "@/content/demo";
import { anonClient, isBackendConfigured } from "@/lib/backend/server";
import { CONTRIBUTION_SELECT, toContribution, type ContributionRow } from "@/lib/backend/rows";
import { dailyMix, dailyPeople, parseDiscoverQuery, searchDiscover, type DiscoverItem, type DiscoverPerson } from "@/lib/discover/search";
import { CATEGORIES, type Category } from "@/lib/domain/types";
import { COUNTRY_NAMES } from "@/lib/geo/countries.generated";
import { MAP_HEIGHT, MAP_WIDTH, worldShapes } from "@/lib/geo/worldMap";

export const metadata: Metadata = {
  title: "Discover people who give back",
  description: "An opt-in directory and map of Giveback Profiles. Find people who share projects, articles, talks and events.",
  alternates: { canonical: "/discover" },
};

type Search = { q?: string; category?: string };

const NOT_SHARED = "__";
const MAX_PEOPLE = 500;
const MAX_ITEMS = 1000;
const SHOWN_ITEMS = 24;
const FEW_PEOPLE = 6;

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

function href(current: { q: string; category: Category | null }, change: Partial<{ q: string; category: Category | null }>) {
  const next = { ...current, ...change };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  if (next.category) params.set("category", next.category);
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

function WorldMap({ byCountry }: { byCountry: Map<string, DiscoverPerson[]> }) {
  const lit = new Set([...byCountry.keys()].filter((k) => k !== NOT_SHARED));
  return (
    <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} role="img" aria-labelledby="map-title" className="h-auto w-full">
      <title id="map-title">{lit.size ? `World map with ${lit.size} highlighted countries` : "World map"}</title>
      {worldShapes().map((shape, index) => {
        const isLit = !!shape.code && lit.has(shape.code);
        const path = (
          <path
            key={`${shape.code ?? "x"}-${index}`}
            d={shape.path}
            className={isLit ? "fill-accent hover:fill-accent-strong stroke-card" : "fill-paper-2 stroke-card"}
            strokeWidth={0.6}
          >
            {shape.code && COUNTRY_NAMES[shape.code] ? <title>{COUNTRY_NAMES[shape.code]}</title> : null}
          </path>
        );
        return isLit ? (
          <a key={`a-${shape.code}-${index}`} href={`#country-${shape.code}`} aria-label={`People in ${COUNTRY_NAMES[shape.code!]}`}>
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
  const filtering = !!(query.q || query.category);
  const total = directory.people.length;

  const day = new Date().toISOString().slice(0, 10);
  const items = filtering ? result.items : dailyMix(result.items, day);
  const byCountry = new Map<string, DiscoverPerson[]>();
  for (const p of dailyPeople(result.people, day)) {
    const key = p.country && COUNTRY_NAMES[p.country] ? p.country : NOT_SHARED;
    byCountry.set(key, [...(byCountry.get(key) ?? []), p]);
  }
  const groups = [...byCountry.entries()].sort(([a], [b]) =>
    a === NOT_SHARED ? 1 : b === NOT_SHARED ? -1 : COUNTRY_NAMES[a].localeCompare(COUNTRY_NAMES[b], "en"),
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <p className="text-accent-strong text-sm font-semibold tracking-wider uppercase">{DISCOVER.eyebrow}</p>
      <h1 className="mt-2 font-serif text-4xl font-semibold sm:text-5xl">{DISCOVER.heading}</h1>
      <p className="text-ink/85 mt-4 max-w-2xl text-lg">{DISCOVER.lead}</p>

      {total > 0 ? (
        <form
          method="get"
          action="/discover"
          role="search"
          className="border-line bg-card mt-8 grid gap-3 rounded-2xl border p-4 sm:grid-cols-[1fr_auto_auto]"
        >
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
          <button className="bg-ink text-paper hover:bg-ink/90 min-h-11 rounded-lg px-5 font-semibold">Search</button>
        </form>
      ) : null}

      {result.categories.length > 0 ? (
        <nav aria-label="Categories" className="mt-4 flex flex-wrap gap-2">
          {result.categories.map((c) => (
            <Link
              key={c}
              href={href(query, { category: query.category === c ? null : c })}
              aria-current={query.category === c ? "true" : undefined}
              className={`rounded-full ${query.category === c ? "ring-ink ring-2" : ""}`}
            >
              <CategoryChip category={c} />
            </Link>
          ))}
          {filtering ? (
            <Link href="/discover" className="text-muted self-center text-sm underline">
              Clear filters
            </Link>
          ) : null}
        </nav>
      ) : null}

      {total > 0 && total < FEW_PEOPLE && !filtering ? <p className="text-muted mt-4 text-sm">{DISCOVER.fewPeople}</p> : null}

      {total === 0 ? (
        <section className="border-line mt-8 rounded-3xl border border-dashed p-6 sm:p-8">
          <WorldMap byCountry={byCountry} />
          <h2 className="mt-6 font-serif text-2xl font-semibold">{DISCOVER.empty}</h2>
          <p className="text-ink/85 mt-2 max-w-2xl">{DISCOVER.emptyBody}</p>
          <div className="mt-5 max-w-sm">
            <ExampleCard />
          </div>
        </section>
      ) : filtering && result.people.length === 0 ? (
        <section className="border-line mt-8 rounded-3xl border border-dashed p-6 text-center sm:p-8" aria-live="polite">
          <h2 className="font-serif text-2xl font-semibold">{DISCOVER.noResults}</h2>
          <p className="text-ink/85 mx-auto mt-2 max-w-xl">{DISCOVER.noResultsBody}</p>
          <Link href="/discover" className="text-accent-strong mt-4 inline-block font-semibold underline">
            See everyone in Discover
          </Link>
        </section>
      ) : null}

      {result.items.length > 0 ? (
        <section className="mt-10" aria-labelledby="discover-items">
          <h2 id="discover-items" className="flex items-center gap-4 font-serif text-2xl font-semibold">
            {DISCOVER.contributionsHeading}
            <span className="bg-line h-px flex-1" aria-hidden />
          </h2>
          <p className="text-muted mt-2 text-sm" aria-live="polite">
            {filtering
              ? result.items.length > SHOWN_ITEMS
                ? `The ${SHOWN_ITEMS} newest of ${result.items.length} matches.`
                : "Newest first."
              : "Today's mix: everyone takes turns, and the order changes every day."}
          </p>
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {items.slice(0, SHOWN_ITEMS).map((c) => (
              <li key={c.id} className="flex flex-col gap-2">
                <ContributionCard contribution={c} headingLevel={3} />
                <Link href={`/u/${c.person.slug}`} className="text-muted hover:text-ink px-1 text-sm">
                  Shared by <span className="font-semibold">{c.person.displayName}</span> →
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {result.people.length > 0 ? (
        <section className="mt-12" aria-labelledby="discover-people">
          <h2 id="discover-people" className="font-serif text-2xl font-semibold">
            {DISCOVER.peopleHeading}
          </h2>
          <figure className="border-line bg-card mt-4 overflow-hidden rounded-3xl border p-3 sm:p-6">
            <WorldMap byCountry={byCountry} />
            <figcaption className="text-muted mt-3 text-center text-sm">{DISCOVER.caption}</figcaption>
          </figure>
          <div className="mt-8 space-y-10">
            {groups.map(([code, list]) => (
              <section key={code} id={`country-${code}`} className="scroll-mt-24" aria-labelledby={`h-${code}`}>
                <h3 id={`h-${code}`} className="flex items-center gap-4 font-serif text-xl font-semibold">
                  {code === NOT_SHARED ? DISCOVER.notShared : COUNTRY_NAMES[code]}
                  <span className="bg-line h-px flex-1" aria-hidden />
                </h3>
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
