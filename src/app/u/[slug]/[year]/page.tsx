import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { COPY } from "@/content/en";
import { BackendPaused } from "@/components/BackendPaused";
import { Icon } from "@/components/Icon";
import { YearbookView } from "@/components/YearbookView";
import { BackendUnavailableError, getPublicYearbook } from "@/lib/backend/publicData";
import { CreateYourOwn, ShareBar } from "@/components/ShareBar";
import { requestOrigin } from "@/lib/origin";
import { profileRobots } from "@/lib/site";
import { IMAGE_FORMATS, cardVersion, type ImageFormat } from "@/lib/yearbook/layout";

type Params = { slug: string; year: string };

async function load(slug: string, year: string) {
  if (!/^\d{4}$/.test(year)) return null;
  try {
    return await getPublicYearbook(slug, Number(year));
  } catch (error) {
    if (error instanceof BackendUnavailableError) return "unavailable" as const;
    throw error;
  }
}

type Loaded = Exclude<Awaited<ReturnType<typeof load>>, null | "unavailable">;

/** Version of the image, so shared links show the current yearbook rather than a cached old one. */
function imageRev(data: Loaded, profileUrl: string): string {
  return cardVersion({ profile: data.profile, yearbook: data.yearbook, contributions: data.contributions, profileUrl });
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug, year } = await params;
  const data = await load(slug, year);
  if (!data || data === "unavailable") return { title: "Yearbook not found", robots: { index: false } };
  const title = `${data.profile.displayName}: My Year of Giving Back ${year}`;
  const description = data.yearbook.headline || `What ${data.profile.displayName} shared with the community in ${year}.`;
  const image = `/u/${slug}/${year}/image/landscape?rev=${imageRev(data, `${await requestOrigin()}/u/${slug}`)}`;
  return {
    title,
    description,
    alternates: { canonical: `/u/${slug}/${year}` },
    robots: profileRobots(data.profile, data.isDemo),
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 627 }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function YearbookPage({ params }: { params: Promise<Params> }) {
  const { slug, year } = await params;
  const data = await load(slug, year);
  if (data === "unavailable") return <BackendPaused />;
  if (!data) notFound();
  const origin = await requestOrigin();
  const rev = imageRev(data, `${origin}/u/${slug}`);

  return (
    <div className="paper-grain">
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        {data.isDemo ? (
          <p
            role="note"
            className="border-ink/15 bg-paper-2 mb-8 flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm"
          >
            <span className="bg-ink text-paper rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase">{COPY.demoBadge}</span>
            {COPY.demoBanner}
          </p>
        ) : null}
        <YearbookView profile={data.profile} yearbook={data.yearbook} contributions={data.contributions} />

        <section className="border-line bg-card mt-14 rounded-3xl border p-6" aria-labelledby="share">
          <h2 id="share" className="font-serif text-2xl font-semibold">
            Share this yearbook
          </h2>
          <p className="text-muted mt-1 text-sm">
            Images are generated from the published data. Every item links back to its original source on the profile.
          </p>
          <div className="mt-4">
            <ShareBar url={`${origin}/u/${slug}/${year}`} title={`${data.profile.displayName}: My Year of Giving Back ${year}`} />
          </div>
          <ul className="mt-4 flex flex-wrap gap-3">
            {(Object.keys(IMAGE_FORMATS) as ImageFormat[]).map((format) => (
              <li key={format}>
                <a
                  href={`/u/${slug}/${year}/image/${format}?rev=${rev}`}
                  download={`giveback-${slug}-${year}-${format}.png`}
                  className="border-line hover:border-accent inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium"
                >
                  <Icon name="download" /> {IMAGE_FORMATS[format].label}
                </a>
              </li>
            ))}
          </ul>
          <Link href={`/u/${slug}`} className="text-accent-strong mt-6 inline-flex items-center gap-2 font-semibold hover:underline">
            See every contribution in the full profile <span aria-hidden>→</span>
          </Link>
        </section>
        <CreateYourOwn />
      </div>
    </div>
  );
}
