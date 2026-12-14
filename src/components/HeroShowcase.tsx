import Image from "next/image";
import Link from "next/link";
import { COPY } from "@/content/en";
import { DEMO_CONTRIBUTIONS, DEMO_PROFILE, DEMO_YEARBOOK } from "@/content/demo";
import { CategoryChip } from "./ContributionCard";
import { Icon } from "./Icon";
import { Timeline } from "./Timeline";

const featured = DEMO_YEARBOOK.featuredIds
  .filter((id) => id !== DEMO_YEARBOOK.favoriteId)
  .slice(0, 3)
  .map((id) => DEMO_CONTRIBUTIONS.find((c) => c.id === id)!);

/**
 * What a visitor can create, shown as the real outputs of the demo profile:
 * the generated yearbook image behind, the profile with its timeline and linked items in front.
 */
export function HeroShowcase() {
  return (
    <div className="relative mx-auto w-full max-w-xl min-w-0 pb-6 lg:pb-0" aria-label="What you can create: a demo yearbook and profile">
      <span className="bg-ink text-paper absolute -top-3 right-2 z-20 rotate-2 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase">
        {COPY.demoBadge}
      </span>

      <Link
        href="/u/demo/2026"
        className="border-line shadow-ink/15 relative z-0 ml-auto block w-[78%] rotate-3 overflow-hidden rounded-2xl border shadow-2xl transition-transform hover:rotate-1"
      >
        <Image
          src="/u/demo/2026/image/square"
          alt="The 2026 yearbook image generated for the demo profile: headline, favorite contribution, highlights, chosen counts and a QR code to the profile."
          width={1080}
          height={1080}
          unoptimized
          priority
          className="h-auto w-full"
        />
      </Link>

      <div className="border-line bg-card shadow-ink/10 relative z-10 -mt-[30%] w-[86%] -rotate-1 rounded-2xl border p-4 shadow-xl sm:p-5">
        <div className="flex items-center gap-3">
          <div className="bg-sage flex h-10 w-10 items-center justify-center rounded-full font-serif text-lg text-white" aria-hidden>
            N
          </div>
          <div className="min-w-0">
            <p className="text-ink truncate font-semibold">{DEMO_PROFILE.displayName}</p>
            <p className="text-muted text-xs">Giveback Profile · {DEMO_CONTRIBUTIONS.length} public contributions</p>
          </div>
        </div>
        <div className="mt-3">
          <Timeline contributions={DEMO_CONTRIBUTIONS} size="sm" maxYears={1} linkBase="/u/demo" />
        </div>
        <ul className="mt-3 space-y-2">
          {featured.map((c) => (
            <li key={c.id} className="bg-paper flex min-w-0 items-center gap-2 rounded-lg px-2.5 py-2 text-sm">
              <CategoryChip category={c.category} compact />
              <span className="min-w-0 flex-1 truncate">{c.title}</span>
              <Icon name="link" className="text-accent h-4 w-4 shrink-0" label="Has a source link" />
            </li>
          ))}
        </ul>
        <Link href="/u/demo" className="text-accent-strong mt-3 inline-flex items-center gap-1 text-sm font-semibold hover:underline">
          Open the full demo profile <span aria-hidden>→</span>
        </Link>
      </div>
    </div>
  );
}
