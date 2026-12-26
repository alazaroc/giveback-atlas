"use client";
import Link from "next/link";
import { profileCompleteness } from "@/lib/domain/profileCompleteness";
import type { CompletenessKey } from "@/lib/domain/profileCompleteness";
import { useWorkspace } from "./WorkspaceContext";

/** Where each missing item is filled in, so the list is a way to act and not only a report. */
const TARGETS: Record<CompletenessKey, string> = {
  name: "/dashboard/page?edit=1#p-name",
  country: "/dashboard/page?edit=1#p-country",
  photo: "/dashboard/page?edit=1#about-you",
  bio: "/dashboard/page?edit=1#p-bio",
  communities: "/dashboard/page?edit=1#p-badges",
  contribution: "/dashboard/contributions",
};

/** "Profile X% complete" with what is missing. `compact` is the one-line version for other tabs. */
export function ProfileCompleteness({ compact = false }: { compact?: boolean }) {
  const { profile, contributions } = useWorkspace();
  if (!profile) return null;
  const { percent, missing } = profileCompleteness(profile, contributions.length);
  if (compact && missing.length === 0) return null;

  const bar = (
    <div
      role="progressbar"
      aria-label="Profile completeness"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="bg-paper-2 h-2 w-full overflow-hidden rounded-full"
    >
      <div className="bg-accent h-full rounded-full" style={{ width: `${percent}%` }} />
    </div>
  );

  if (compact) {
    return (
      <Link
        href="/dashboard/page?edit=1"
        className="border-line bg-card hover:border-ink block cursor-pointer space-y-2 rounded-2xl border px-4 py-3 text-sm"
      >
        <span className="flex items-center justify-between gap-3 font-semibold">
          <span>Profile {percent}% complete</span>
          <span className="text-accent-strong">Finish it →</span>
        </span>
        {bar}
      </Link>
    );
  }

  return (
    <section className="border-line bg-card space-y-3 rounded-2xl border p-5" aria-labelledby="completeness">
      <h2 id="completeness" className="font-serif text-2xl font-semibold">
        Profile {percent}% complete
      </h2>
      {bar}
      {missing.length === 0 ? (
        <p className="text-sm">Everything is filled in.</p>
      ) : (
        <>
          <p className="text-muted text-sm">Still missing:</p>
          <ul className="flex flex-wrap gap-2 text-sm">
            {missing.map((item) => (
              <li key={item.key}>
                <Link
                  href={TARGETS[item.key]}
                  className="border-line hover:border-ink inline-flex min-h-11 cursor-pointer items-center rounded-full border px-3 font-semibold"
                >
                  {item.label}
                  {item.required ? " (required)" : ""}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
