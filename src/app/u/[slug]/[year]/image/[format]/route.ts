import { BackendUnavailableError, getPublicYearbook } from "@/lib/backend/publicData";
import { requestOrigin } from "@/lib/origin";
import { renderCard } from "@/lib/yearbook/image";
import { isImageFormat, layoutCard } from "@/lib/yearbook/layout";

/** Public, deterministic PNG of a published yearbook. Unpublished or unknown yearbooks return 404. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; year: string; format: string }> }) {
  const { slug, year, format } = await params;
  if (!isImageFormat(format) || !/^\d{4}$/.test(year)) return new Response("Not found", { status: 404 });
  try {
    const data = await getPublicYearbook(slug, Number(year));
    if (!data) return new Response("Not found", { status: 404 });
    const origin = await requestOrigin();
    const profileUrl = `${origin}/u/${slug}`;
    const layout = layoutCard({ profile: data.profile, yearbook: data.yearbook, contributions: data.contributions, profileUrl }, format);
    // Short cache: unpublishing must take effect quickly (spec R-PRI-4). ?rev= busts caches on edits.
    return await renderCard(layout, { "cache-control": "public, max-age=300, s-maxage=300" }, profileUrl);
  } catch (error) {
    if (error instanceof BackendUnavailableError) return new Response("Temporarily unavailable", { status: 503 });
    console.error("yearbook image failed", (error as Error).message);
    return new Response("Could not render the image", { status: 500 });
  }
}
