import type { Metadata } from "next";
import { Avatar } from "@/components/Avatar";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CATEGORY_LABELS, COPY } from "@/content/en";
import { CategoryChip, ContributionCard, GithubMark } from "@/components/ContributionCard";
import { Icon } from "@/components/Icon";
import { BackendPaused } from "@/components/BackendPaused";
import { FilterDisclosure } from "@/components/FilterDisclosure";
import { FilterForm } from "@/components/FilterForm";
import { Timeline } from "@/components/Timeline";
import { CreateYourOwn, ShareBar } from "@/components/ShareBar";
import { BackendUnavailableError, getPublicProfile, getPublicYearbook } from "@/lib/backend/publicData";
import { requestOrigin } from "@/lib/origin";
import { profileRobots } from "@/lib/site";
import { avatarSrc } from "@/lib/avatar/avatar";
import { profileJsonLd, serializeJsonLd } from "@/lib/seo/profileJsonLd";
import { cardVersion } from "@/lib/yearbook/layout";
import { belongsToYear, groupByYearAndCategory, isPublicContribution, latestYearOf, visibleCounts } from "@/lib/domain/publication";
import { CATEGORIES, type Category } from "@/lib/domain/types";
import { socialLinksOf } from "@/lib/domain/socialLinks";

type Params = { slug: string };
type Search = { year?: string; category?: string; q?: string };

async function load(slug: string) {
  try {
    return await getPublicProfile(slug);
  } catch (error) {
    if (error instanceof BackendUnavailableError) return "unavailable" as const;
    throw error;
  }
}

/** The latest yearbook's image, versioned by what it shows, as the profile's social card. */
async function latestImage(slug: string, year: number | undefined): Promise<string | undefined> {
  if (!year) return undefined;
  const data = await getPublicYearbook(slug, year).catch(() => null);
  if (!data) return undefined;
  const profileUrl = `${await requestOrigin()}/u/${slug}`;
  return `/u/${slug}/${year}/image/landscape?rev=${cardVersion({ ...data, profileUrl })}`;
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await load(slug);
  if (!data || data === "unavailable") return { title: "Profile not found", robots: { index: false } };
  const title = `${data.profile.displayName}'s Giveback Profile`;
  const description =
    data.profile.bio || `Projects, articles, talks, tools and events ${data.profile.displayName} shared with the community.`;
  const image = await latestImage(slug, data.years[0]);
  return {
    title,
    description,
    alternates: { canonical: `/u/${slug}` },
    robots: profileRobots(data.profile, data.isDemo),
    openGraph: { title, description, type: "profile", images: image ? [image] : undefined },
    twitter: { card: "summary_large_image", title, description, images: image ? [image] : undefined },
  };
}

function filterHref(slug: string, current: Search, change: Partial<Search>) {
  const next = { ...current, ...change };
  const query = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]).toString();
  return `/u/${slug}${query ? `?${query}` : ""}`;
}

export default async function ProfilePage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Search> }) {
  const { slug } = await params;
  const search = await searchParams;
  const data = await load(slug);
  if (data === "unavailable") return <BackendPaused />;
  if (!data) notFound();

  const { profile, contributions, isDemo, years } = data;
  const origin = await requestOrigin();
  const publicItems = contributions.filter(isPublicContribution);
  const allYears = [...new Set(publicItems.map(latestYearOf).filter((y): y is number => y !== null))].sort((a, b) => b - a);
  const year = search.year && /^\d{4}$/.test(search.year) ? Number(search.year) : undefined;
  const category = CATEGORIES.includes(search.category as Category) ? (search.category as Category) : undefined;
  const q = (search.q ?? "").trim().toLowerCase().slice(0, 100);

  const filtered = publicItems.filter(
    (c) =>
      (!year || belongsToYear(c, year)) &&
      (!category || c.category === category) &&
      (!q || `${c.title} ${c.description}`.toLowerCase().includes(q)),
  );
  const counts = visibleCounts(publicItems, profile.countVisibility, year);
  const groups = groupByYearAndCategory(filtered);
  const filterSummary = [year ?? "All years", category ? CATEGORY_LABELS[category] : "All categories", ...(q ? [`“${q}”`] : [])].join(
    " · ",
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(profileJsonLd(profile, publicItems, origin, avatarSrc(profile.slug, profile.avatarVersion))),
        }}
      />
      {isDemo ? (
        <p role="note" className="border-ink/15 bg-paper-2 mb-6 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm">
          <span className="bg-ink text-paper rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase">{COPY.demoBadge}</span>
          {COPY.demoBanner}
        </p>
      ) : null}

      <header className="border-line border-b pb-8">
        <p className="text-accent-strong text-sm font-semibold tracking-wider uppercase">Giveback Profile</p>
        <div className="mt-2 flex items-center gap-4">
          <Avatar name={profile.displayName} slug={profile.slug} version={profile.avatarVersion} size="lg" />
          <h1 className="font-serif text-4xl font-semibold sm:text-5xl">{profile.displayName}</h1>
        </div>
        {profile.bio ? <p className="text-ink/85 mt-4 max-w-2xl text-lg">{profile.bio}</p> : null}
        {socialLinksOf(profile).length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label={`Connect with ${profile.displayName}`}>
            {socialLinksOf(profile).map((link) => (
              <li key={link.network}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="me noopener noreferrer"
                  className="border-line bg-card hover:border-ink inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-4 text-sm font-semibold"
                >
                  {link.network === "github" ? <GithubMark className="h-4 w-4" /> : <Icon name="users" className="h-4 w-4" />}
                  {link.network === "github" ? "Follow on GitHub" : "Connect on LinkedIn"}
                  <Icon name="external" className="text-muted h-3.5 w-3.5" />
                </a>
              </li>
            ))}
          </ul>
        ) : null}
        {profile.badges.length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Affiliations">
            {profile.badges.map((badge) => (
              <li key={badge} className="border-line bg-card text-ink/80 rounded-full border px-3 py-1 text-sm">
                {badge}
              </li>
            ))}
          </ul>
        ) : null}
        {years.length > 0 ? (
          <div className="mt-6 flex flex-wrap gap-2">
            {years.map((y) => (
              <Link
                key={y}
                href={`/u/${slug}/${y}`}
                className="bg-accent hover:bg-accent-strong inline-flex items-center gap-2 rounded-xl px-4 py-2 font-semibold text-white"
              >
                <Icon name="sparkle" /> My Year of Giving Back {y}
              </Link>
            ))}
          </div>
        ) : null}
        <div className="mt-6">
          <ShareBar url={`${origin}/u/${slug}`} title={`${profile.displayName}'s Giveback Profile`} />
        </div>
      </header>

      <section className="mt-8" aria-labelledby="timeline-heading">
        <h2 id="timeline-heading" className="text-muted mb-3 text-sm font-semibold tracking-wider uppercase">
          What was shared, month by month
        </h2>
        <Timeline contributions={publicItems} />
      </section>

      <FilterDisclosure summary={filterSummary}>
        <FilterForm
          action={`/u/${slug}`}
          className="border-line bg-card grid gap-3 rounded-2xl border p-4 sm:grid-cols-[1fr_auto]"
          role="search"
        >
          <label className="border-line bg-paper flex items-center gap-2 rounded-lg border px-3">
            <Icon name="search" className="text-muted h-4 w-4" />
            <span className="sr-only">Search contributions</span>
            <input
              type="search"
              name="q"
              defaultValue={search.q ?? ""}
              placeholder="Search titles and descriptions"
              className="min-h-11 w-full bg-transparent outline-none"
            />
          </label>
          <label htmlFor="filter-year" className="sr-only">
            Year
          </label>
          <div>
            <select
              id="filter-year"
              name="year"
              defaultValue={year ?? ""}
              className="border-line bg-paper min-h-11 w-full rounded-lg border px-3"
            >
              <option value="">All years</option>
              {allYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          {category ? <input type="hidden" name="category" value={category} /> : null}
        </FilterForm>

        <nav aria-label="Categories" className="mt-4 flex flex-wrap gap-2">
          {CATEGORIES.filter((c) => publicItems.some((i) => i.category === c)).map((c) => (
            <Link
              key={c}
              href={filterHref(slug, search, { category: category === c ? undefined : c })}
              scroll={false}
              replace
              aria-current={category === c ? "true" : undefined}
              className={`inline-flex min-h-11 cursor-pointer items-center rounded-full ${category === c ? "ring-ink ring-2" : ""}`}
            >
              <CategoryChip category={c} />
              {counts[c] !== undefined ? <span className="text-muted ml-1 text-sm">{counts[c]}</span> : null}
            </Link>
          ))}
        </nav>
      </FilterDisclosure>

      <p className="text-muted mt-4 text-sm" aria-live="polite">
        {filtered.length === publicItems.length
          ? `${publicItems.length} contributions`
          : `${filtered.length} of ${publicItems.length} contributions`}
        {year || category || q ? (
          <>
            {" · "}
            <Link href={`/u/${slug}`} scroll={false} replace className="underline">
              Clear filters
            </Link>
          </>
        ) : null}
      </p>

      {groups.length === 0 ? (
        <p className="border-line text-muted mt-10 rounded-2xl border border-dashed p-8 text-center">
          {publicItems.length === 0 ? "No public contributions yet." : COPY.emptyFiltered}
        </p>
      ) : (
        groups.map((group) => (
          <section key={group.year ?? "undated"} className="mt-10" aria-labelledby={`y-${group.year ?? "undated"}`}>
            <h2 id={`y-${group.year ?? "undated"}`} className="flex items-center gap-4 font-serif text-3xl font-semibold">
              {group.year ?? "Undated"}
              <span className="bg-line h-px flex-1" aria-hidden />
            </h2>
            {group.categories.map(({ category: cat, items }) => (
              <div key={cat} className="mt-6">
                <h3 className="text-muted mb-3 text-sm font-semibold tracking-wider uppercase">{CATEGORY_LABELS[cat]}</h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {items.map((c) => (
                    <ContributionCard key={c.id} contribution={c} headingLevel={4} />
                  ))}
                </div>
              </div>
            ))}
          </section>
        ))
      )}
      <CreateYourOwn />
    </div>
  );
}
