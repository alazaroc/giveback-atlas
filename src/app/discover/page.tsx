import type { Metadata } from "next";
import Link from "next/link";
import { BackendPaused } from "@/components/BackendPaused";
import { DISCOVER } from "@/content/en";
import { anonClient, isBackendConfigured } from "@/lib/backend/server";
import { COUNTRY_NAMES } from "@/lib/geo/countries.generated";
import { MAP_HEIGHT, MAP_WIDTH, worldShapes } from "@/lib/geo/worldMap";

export const metadata: Metadata = {
  title: "Discover people who give back",
  description: "A map of published Giveback Profiles. Find people near you who share projects, articles, talks and events.",
  alternates: { canonical: "/discover" },
};

interface Person {
  slug: string;
  display_name: string;
  bio: string | null;
  country: string | null;
}

const NOT_SHARED = "__";

async function loadPeople(): Promise<Person[] | "unavailable"> {
  if (!isBackendConfigured()) return [];
  const { data, error } = await anonClient()
    .from("profiles")
    .select("slug, display_name, bio, country, is_demo")
    .eq("is_published", true)
    .eq("is_demo", false)
    .order("published_at", { ascending: false })
    .limit(500);
  if (error) {
    console.error("discover query failed", error.code, error.message);
    return "unavailable";
  }
  return (data ?? []) as Person[];
}

export default async function DiscoverPage() {
  const people = await loadPeople();
  if (people === "unavailable") return <BackendPaused />;

  const byCountry = new Map<string, Person[]>();
  for (const p of people) {
    const key = p.country && COUNTRY_NAMES[p.country] ? p.country : NOT_SHARED;
    byCountry.set(key, [...(byCountry.get(key) ?? []), p]);
  }
  const groups = [...byCountry.entries()].sort(([a], [b]) =>
    a === NOT_SHARED ? 1 : b === NOT_SHARED ? -1 : COUNTRY_NAMES[a].localeCompare(COUNTRY_NAMES[b], "en"),
  );
  const lit = new Set([...byCountry.keys()].filter((k) => k !== NOT_SHARED));

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <p className="text-accent-strong text-sm font-semibold tracking-wider uppercase">{DISCOVER.eyebrow}</p>
      <h1 className="mt-2 font-serif text-4xl font-semibold sm:text-5xl">{DISCOVER.heading}</h1>
      <p className="text-ink/85 mt-4 max-w-2xl text-lg">{DISCOVER.lead}</p>

      <figure className="border-line bg-card mt-8 overflow-hidden rounded-3xl border p-3 sm:p-6">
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
                {shape.code && COUNTRY_NAMES[shape.code] ? (
                  <title>{`${COUNTRY_NAMES[shape.code]}${isLit ? ` · ${byCountry.get(shape.code)!.length} people` : ""}`}</title>
                ) : null}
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
        <figcaption className="text-muted mt-3 text-center text-sm">{people.length === 0 ? DISCOVER.empty : DISCOVER.caption}</figcaption>
      </figure>

      {groups.length > 0 ? (
        <div className="mt-10 space-y-10">
          {groups.map(([code, list]) => (
            <section key={code} id={`country-${code}`} className="scroll-mt-24" aria-labelledby={`h-${code}`}>
              <h2 id={`h-${code}`} className="flex items-center gap-4 font-serif text-2xl font-semibold">
                {code === NOT_SHARED ? DISCOVER.notShared : COUNTRY_NAMES[code]}
                <span className="bg-line h-px flex-1" aria-hidden />
              </h2>
              <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((person) => (
                  <li key={person.slug}>
                    <Link
                      href={`/u/${person.slug}`}
                      className="border-line bg-card hover:border-accent block h-full rounded-2xl border p-5"
                    >
                      <p className="font-semibold">{person.display_name}</p>
                      {person.bio ? <p className="text-ink/80 mt-1 line-clamp-3 text-sm">{person.bio}</p> : null}
                      <p className="text-accent-strong mt-3 text-sm font-semibold">See their Giveback Profile →</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : null}

      <div className="border-line bg-paper-2 mt-12 rounded-3xl border p-6 text-center">
        <p className="font-serif text-2xl font-semibold">{DISCOVER.ctaHeading}</p>
        <p className="text-ink/85 mt-2">{DISCOVER.ctaBody}</p>
        <Link
          href="/create"
          className="bg-accent hover:bg-accent-strong mt-4 inline-flex min-h-11 items-center rounded-xl px-5 font-semibold text-white"
        >
          Create your Giveback Profile
        </Link>
      </div>
    </div>
  );
}
