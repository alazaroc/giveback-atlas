"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY_LABELS, COPY } from "@/content/en";
import { findDuplicates, mergeUrls } from "@/lib/dedupe/duplicates";
import { reviewHints } from "@/lib/domain/hints";
import { CATEGORY_RULES } from "@/lib/domain/categories";
import { validateContribution } from "@/lib/domain/validate";
import { CATEGORIES, type Candidate, type Category, type Contribution } from "@/lib/domain/types";
import { CategoryChip, SourceLinks } from "../ContributionCard";
import { Button, EmptyState, Notice } from "../ui";
import { ContributionForm } from "./ContributionForm";
import { DuplicateCompare, Side } from "./DuplicateCompare";
import Link from "next/link";
import { useWorkspace } from "./WorkspaceContext";

function toContribution(candidate: Candidate, category: Category): Contribution {
  const rule = CATEGORY_RULES[category];
  return {
    id: "",
    category,
    role: rule.roles.includes(candidate.role) ? candidate.role : rule.defaultRole,
    title: candidate.title,
    description: candidate.description,
    firstPublishedAt: candidate.firstPublishedAt,
    lastUpdatedAt: candidate.lastUpdatedAt,
    editorialStatus: "approved",
    visibility: "visible",
    provenance: "discovered",
    verified: false,
    sourcePlatform: candidate.sourcePlatform,
    canonicalKey: candidate.canonicalKey,
    urls: candidate.urls,
  };
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Where a candidate came from: the profile for GitHub and DEV, the site for a blog (several feeds stay distinguishable). */
function originLabel(c: Candidate): string {
  const link = c.urls.find((u) => u.isCanonical) ?? c.urls[0];
  if (c.sourcePlatform === "rss") return `from ${link ? hostOf(link.url) : "a feed"}`;
  return c.sourcePlatform === "devto" ? "from dev.to" : "from GitHub";
}

function dateLabel(c: Candidate): string | null {
  const created = c.firstPublishedAt?.slice(0, 4);
  const updated = c.lastUpdatedAt?.slice(0, 4);
  if (created && updated && created !== updated) return `created ${created} · active ${updated}`;
  return c.firstPublishedAt;
}

const PAGE_SIZE = 20;

/**
 * Step 2: decide on each candidate (accept, decide later, skip), compare possible duplicates side by side,
 * and come back to anything later. `refreshKey` reloads the list after a new search on the same page.
 */
export function CandidateReview({ refreshKey = 0, nextHref }: { refreshKey?: number; nextHref: string }) {
  const { store, contributions, reload } = useWorkspace();
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [categories, setCategories] = useState<Record<string, Category>>({});
  const [editing, setEditing] = useState<Candidate | null>(null);
  const [showRejected, setShowRejected] = useState(false);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [showLater, setShowLater] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Feedback for review actions appears where the reader is looking, not at the top of the page. */
  const showToast = (value: { tone: "success" | "error"; text: string }) => {
    setToast(value);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  };

  const loadCandidates = useCallback(async () => {
    setCandidates(await store.listCandidates());
  }, [store]);

  useEffect(() => {
    let cancelled = false;
    store
      .listCandidates()
      .then((c) => !cancelled && setCandidates(c))
      .catch((e: Error) => !cancelled && setLoadError(e.message));
    return () => {
      cancelled = true;
    };
  }, [store, refreshKey]);

  const pending = candidates.filter((c) => c.reviewState === "pending");
  const later = candidates.filter((c) => c.reviewState === "later");
  const rejected = candidates.filter((c) => c.reviewState === "rejected");
  const duplicatesOf = useMemo(() => {
    const map = new Map<string, ReturnType<typeof findDuplicates>>();
    for (const c of pending) map.set(c.id, findDuplicates(c, contributions));
    return map;
  }, [pending, contributions]);
  const categoryOf = (c: Candidate) => categories[c.id] ?? c.category;
  const [distinct, setDistinct] = useState<Set<string>>(new Set());
  /** Two found items that look like the same work (a crosspost, the same talk twice): shown first, as a pair. */
  const pairs = useMemo(() => {
    const used = new Set<string>();
    const found: { a: Candidate; b: Candidate; detail: string }[] = [];
    pending.forEach((a, i) => {
      if (used.has(a.id)) return;
      for (const b of pending.slice(i + 1)) {
        if (used.has(b.id) || distinct.has(`${a.id}|${b.id}`)) continue;
        const [match] = findDuplicates(a, [b]);
        if (!match) continue;
        found.push({ a, b, detail: match.detail });
        used.add(a.id).add(b.id);
        break;
      }
    });
    return found;
  }, [pending, distinct]);
  const inPairs = new Set(pairs.flatMap((p) => [p.a.id, p.b.id]));
  const ordered = [
    ...pending.filter((c) => !inPairs.has(c.id) && (duplicatesOf.get(c.id) ?? []).length > 0),
    ...pending.filter((c) => !inPairs.has(c.id) && (duplicatesOf.get(c.id) ?? []).length === 0),
  ];

  async function accept(candidate: Candidate, contribution = toContribution(candidate, categoryOf(candidate))) {
    const errors = validateContribution(contribution);
    if (Object.keys(errors).length) {
      setEditing(candidate);
      showToast({ tone: "error", text: "This one needs a small fix before it can be saved." });
      return;
    }
    await store.saveContribution(contribution);
    await store.setCandidateState(candidate.id, "accepted");
  }

  async function act(action: () => Promise<void>, text: string) {
    try {
      await action();
      await Promise.all([reload(), loadCandidates()]);
      showToast({ tone: "success", text });
    } catch (e) {
      showToast({ tone: "error", text: (e as Error).message || COPY.genericError });
    }
  }

  const bulkReady = ordered.filter(
    (c) => (duplicatesOf.get(c.id) ?? []).length === 0 && reviewHints({ ...c, category: categoryOf(c) }).length === 0,
  );
  return (
    <div className="space-y-6" id="review">
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}
      {editing ? (
        <ContributionForm
          initial={toContribution(editing, categoryOf(editing))}
          existing={contributions}
          onCancel={() => setEditing(null)}
          onSave={async (c) => {
            await store.saveContribution(c);
            await store.setCandidateState(editing.id, "accepted");
            setEditing(null);
            await Promise.all([reload(), loadCandidates()]);
            showToast({ tone: "success", text: "Added to your catalog." });
          }}
        />
      ) : null}

      <section aria-labelledby="review-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="review-heading" className="font-serif text-2xl font-semibold">
              Review what we found
            </h2>
            <p className="text-muted text-sm">{pending.length} waiting for review</p>
          </div>
          {bulkReady.length > 1 ? (
            <Button
              onClick={() => {
                if (window.confirm(`Add ${bulkReady.length} candidates with no duplicates or warnings to your catalog?`)) {
                  void act(async () => {
                    for (const c of bulkReady) await accept(c);
                  }, `Added ${bulkReady.length} contributions.`);
                }
              }}
            >
              Accept {bulkReady.length} without warnings
            </Button>
          ) : null}
        </div>

        {pending.length === 0 ? (
          <div className="mt-4">
            {contributions.length > 0 ? (
              <EmptyState title="All reviewed">
                <span className="block">Everything you found is decided. Add anything missing below, then create your yearbook.</span>
                <Link
                  href={nextHref}
                  className="bg-accent hover:bg-accent-strong mt-3 inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-white"
                >
                  Next: create your yearbook
                </Link>
              </EmptyState>
            ) : (
              <EmptyState title="Nothing to review yet">Search your places first, or add contributions by hand below.</EmptyState>
            )}
          </div>
        ) : (
          <>
            {pairs.length > 0 ? (
              <section aria-labelledby="pairs-heading" className="border-accent/30 bg-accent-soft/40 mt-4 space-y-4 rounded-2xl border p-4">
                <div>
                  <h3 id="pairs-heading" className="font-semibold">
                    Same thing in two places? Check these first
                  </h3>
                  <p className="text-muted text-sm">
                    An article posted on your blog and on another site, for example. Keep it once, with both links.
                  </p>
                </div>
                <ul className="space-y-4">
                  {pairs.map(({ a, b, detail }) => (
                    <li key={`${a.id}|${b.id}`} className="space-y-3">
                      <p className="text-muted text-xs">{detail}</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Side label="Found" item={{ ...a, category: categoryOf(a) }} />
                        <Side label="Also found" item={{ ...b, category: categoryOf(b) }} />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="primary"
                          onClick={() =>
                            void act(async () => {
                              await accept(a, { ...toContribution(a, categoryOf(a)), urls: mergeUrls(a.urls, b.urls) });
                              await store.setCandidateState(b.id, "merged");
                            }, "Added once, with both links.")
                          }
                        >
                          Same thing: add it once with both links
                        </Button>
                        <Button variant="ghost" onClick={() => setDistinct((d) => new Set(d).add(`${a.id}|${b.id}`))}>
                          They&apos;re different
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            <ul className="mt-4 space-y-4">
              {ordered.slice(0, shown).map((c) => {
                const dupes = duplicatesOf.get(c.id) ?? [];
                const category = categoryOf(c);
                const hints = reviewHints({ ...c, category });
                return (
                  <li key={c.id} className="border-line bg-card rounded-2xl border p-4">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <CategoryChip category={category} />
                      {dateLabel(c) ? <span className="text-muted">{dateLabel(c)}</span> : null}
                      <span className="text-muted text-xs">{originLabel(c)}</span>
                      <span className="text-muted text-xs">{c.verified ? "· verified" : "· not verified"}</span>
                    </div>
                    <h3 className="mt-2 font-serif text-lg font-semibold">{c.title}</h3>
                    {c.description ? <p className="text-ink/85 mt-1 text-sm">{c.description}</p> : null}
                    <div className="mt-3">
                      <SourceLinks contribution={c} />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <label className="text-sm">
                        <span className="text-muted mr-2">Category</span>
                        <select
                          value={category}
                          onChange={(e) => setCategories((m) => ({ ...m, [c.id]: e.target.value as Category }))}
                          className="border-line min-h-9 rounded-lg border bg-white px-2 text-sm"
                        >
                          {CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {CATEGORY_LABELS[cat]}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {hints.map((h) => (
                      <div key={h.code} className="mt-3">
                        <Notice tone="warning">{h.message}</Notice>
                      </div>
                    ))}
                    {dupes.length ? (
                      <div className="bg-accent-soft/50 mt-3 space-y-2 rounded-xl p-3 text-sm">
                        <p className="font-semibold">Already in your catalog? Compare them, then decide:</p>
                        <DuplicateCompare
                          incoming={{ ...c, category }}
                          matches={dupes}
                          existing={contributions}
                          renderActions={(target) => (
                            <Button
                              onClick={() =>
                                void act(async () => {
                                  await store.saveContribution({ ...target, urls: mergeUrls(target.urls, c.urls) });
                                  await store.setCandidateState(c.id, "merged");
                                }, "Links merged into the existing contribution.")
                              }
                            >
                              Same thing: merge the links
                            </Button>
                          )}
                        />
                      </div>
                    ) : null}
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button variant="primary" onClick={() => void act(() => accept(c), "Added to your catalog.")}>
                        Accept
                      </Button>
                      <Button onClick={() => setEditing(c)}>Edit, then accept</Button>
                      <Button
                        variant="ghost"
                        onClick={() =>
                          void act(() => store.setCandidateState(c.id, "later"), "Saved for later. Find it under “Decide later”.")
                        }
                      >
                        Decide later
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() =>
                          void act(() => store.setCandidateState(c.id, "rejected"), "Skipped. You can bring it back from “Skipped”.")
                        }
                      >
                        Not a contribution
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {ordered.length > shown ? (
          <div className="mt-4">
            <Button onClick={() => setShown((n) => n + PAGE_SIZE)}>
              Show {Math.min(PAGE_SIZE, ordered.length - shown)} more ({ordered.length - shown} left)
            </Button>
          </div>
        ) : null}

        {later.length > 0 ? (
          <div className="mt-6">
            <Button variant="ghost" onClick={() => setShowLater((v) => !v)} aria-expanded={showLater}>
              {showLater ? "Hide" : "Show"} {later.length} to decide later
            </Button>
            {showLater ? (
              <ul className="mt-2 space-y-2">
                {later.map((c) => (
                  <li key={c.id} className="border-line bg-card flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 break-words">{c.title}</span>
                    <Button
                      variant="ghost"
                      onClick={() => void act(() => store.setCandidateState(c.id, "pending"), "Back in the review list.")}
                    >
                      Review now
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {rejected.length > 0 ? (
          <div className="mt-6">
            <Button variant="ghost" onClick={() => setShowRejected((v) => !v)} aria-expanded={showRejected}>
              {showRejected ? "Hide" : "Show"} {rejected.length} skipped (you can bring them back)
            </Button>
            {showRejected ? (
              <ul className="mt-2 space-y-2">
                {rejected.map((c) => (
                  <li key={c.id} className="border-line bg-card flex items-center gap-3 rounded-xl border px-3 py-2 text-sm">
                    <span className="flex-1">{c.title}</span>
                    <Button
                      variant="ghost"
                      onClick={() => void act(() => store.setCandidateState(c.id, "pending"), "Back in the review list.")}
                    >
                      Bring it back
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </section>
      {toast ? (
        <div
          role="status"
          className={`fixed inset-x-4 bottom-4 z-40 mx-auto max-w-md rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${toast.tone === "success" ? "border-sage/30 bg-sage-soft text-sage" : "border-danger/30 bg-danger-soft text-danger"}`}
        >
          {toast.text}
        </div>
      ) : null}
    </div>
  );
}
