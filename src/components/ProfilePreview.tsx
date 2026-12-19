import { CATEGORY_LABELS } from "@/content/en";
import { groupByYearAndCategory, isPublicContribution } from "@/lib/domain/publication";
import type { Contribution, Profile } from "@/lib/domain/types";
import { ContributionCard } from "./ContributionCard";
import { Timeline } from "./Timeline";

/** What the public profile will show, built from the owner's own data before anything is published. */
export function ProfilePreview({
  profile,
  contributions,
}: {
  profile: Pick<Profile, "displayName" | "bio">;
  contributions: Contribution[];
}) {
  const publicItems = contributions.filter(isPublicContribution);
  const groups = groupByYearAndCategory(publicItems);
  return (
    <div className="border-line bg-paper rounded-2xl border p-4 sm:p-6" aria-label="Preview of your public profile">
      <p className="text-accent-strong text-xs font-semibold tracking-wider uppercase">Preview · Giveback Profile</p>
      <h3 className="mt-1 font-serif text-3xl font-semibold">{profile.displayName || "Your name"}</h3>
      {profile.bio ? <p className="text-ink/85 mt-2">{profile.bio}</p> : null}
      {publicItems.length === 0 ? (
        <p className="text-muted mt-4 text-sm">Nothing to show yet: accept or add a contribution first.</p>
      ) : (
        <>
          <div className="mt-4">
            <Timeline contributions={publicItems} size="sm" />
          </div>
          {groups.map((group) => (
            <section key={group.year ?? "undated"} className="mt-6">
              <h4 className="font-serif text-2xl font-semibold">{group.year ?? "Undated"}</h4>
              {group.categories.map(({ category, items }) => (
                <div key={category} className="mt-3">
                  <p className="text-muted mb-2 text-xs font-semibold tracking-wider uppercase">{CATEGORY_LABELS[category]}</p>
                  <div className="grid gap-3 md:grid-cols-2">
                    {items.map((c) => (
                      <ContributionCard key={c.id} contribution={c} headingLevel={4} />
                    ))}
                  </div>
                </div>
              ))}
            </section>
          ))}
        </>
      )}
    </div>
  );
}
