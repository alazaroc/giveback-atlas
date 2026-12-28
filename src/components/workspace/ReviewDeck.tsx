"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY_LABELS, COPY } from "@/content/en";
import { findDuplicates, mergeUrls, reviewable } from "@/lib/dedupe/duplicates";
import { reviewHints } from "@/lib/domain/hints";
import { CATEGORY_RULES } from "@/lib/domain/categories";
import { validateContribution } from "@/lib/domain/validate";
import { CATEGORIES, type Candidate, type Category, type Contribution } from "@/lib/domain/types";
import { dateSpan } from "@/lib/site";
import { CategoryChip, SourceLinks } from "../ContributionCard";
import { ActionBar, bigButton } from "../wizard/WizardFrame";
import { Button, EmptyState, Notice } from "../ui";
import { ContributionForm, newContribution } from "./ContributionForm";
import { DuplicateCompare, Side } from "./DuplicateCompare";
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

const dateLabel = (c: Candidate): string => dateSpan(c);

/** More than this many without warnings and a shortcut is offered, because deciding one by one gets long. */
const BULK_MIN = 4;

/**
 * Review, one contribution at a time: the item fills the screen, three clear choices (add, decide later, not a
 * contribution). Two found items that look like the same work come first, as a pair. `refreshKey` reloads the list
 * after a new search. With `onContinue` it is a step of the sign-up window; otherwise it sits inside a workspace tab.
 */
export function ReviewDeck({ refreshKey = 0, onContinue, nextHref }: { refreshKey?: number; onContinue?: () => void; nextHref?: string }) {
  const { store, contributions, reload, profile } = useWorkspace();
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [categories, setCategories] = useState<Record<string, Category>>({});
  const [distinct, setDistinct] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Candidate | null>(null);
  const [addingByHand, setAddingByHand] = useState(false);
  const [showList, setShowList] = useState<"later" | "rejected" | null>(null);
  const [handled, setHandled] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const showToast = (value: { tone: "success" | "error"; text: string }) => {
    setToast(value);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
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

  const all = useMemo(() => candidates ?? [], [candidates]);
  // Items already in the catalog (same source or link) are never offered again.
  const pending = useMemo(() => reviewable(all, contributions), [all, contributions]);
  const later = all.filter((c) => c.reviewState === "later");
  const rejected = all.filter((c) => c.reviewState === "rejected");
  const categoryOf = (c: Candidate) => categories[c.id] ?? c.category;

  const duplicatesOf = useMemo(() => {
    const map = new Map<string, ReturnType<typeof findDuplicates>>();
    for (const c of pending) map.set(c.id, findDuplicates(c, contributions));
    return map;
  }, [pending, contributions]);

  /** Two found items that look like the same work (a crosspost, the same talk twice): shown first, as a pair. */
  const pairs = useMemo(() => {
    const used = new Set<string>();
    const found: { a: Candidate; b: Candidate; detail: string }[] = [];
    // Items that may already be in the catalog are decided alone (merge the links), never paired with another new one.
    const free = pending.filter((c) => (duplicatesOf.get(c.id) ?? []).length === 0);
    free.forEach((a, i) => {
      if (used.has(a.id)) return;
      for (const b of free.slice(i + 1)) {
        if (used.has(b.id) || distinct.has(`${a.id}|${b.id}`)) continue;
        const [match] = findDuplicates(a, [b]);
        if (!match) continue;
        found.push({ a, b, detail: match.detail });
        used.add(a.id).add(b.id);
        break;
      }
    });
    return found;
  }, [pending, distinct, duplicatesOf]);
  const inPairs = new Set(pairs.flatMap((p) => [p.a.id, p.b.id]));
  const queue = [
    ...pending.filter((c) => !inPairs.has(c.id) && (duplicatesOf.get(c.id) ?? []).length > 0),
    ...pending.filter((c) => !inPairs.has(c.id) && (duplicatesOf.get(c.id) ?? []).length === 0),
  ];
  const bulkReady = queue.filter(
    (c) => (duplicatesOf.get(c.id) ?? []).length === 0 && reviewHints({ ...c, category: categoryOf(c) }).length === 0,
  );

  async function accept(candidate: Candidate, contribution = toContribution(candidate, categoryOf(candidate))) {
    const errors = validateContribution(contribution);
    if (Object.keys(errors).length) {
      setEditing(candidate);
      throw new Error("This one needs a small fix before it can be added.");
    }
    await store.saveContribution(contribution);
    await store.setCandidateState(candidate.id, "accepted");
  }

  /** Runs one decision; `decided` is how many items it takes off the pile, to keep "3 of 40" honest. */
  async function act(action: () => Promise<void>, text: string, decided = 1) {
    try {
      await action();
      await Promise.all([reload(), loadCandidates()]);
      setHandled((n) => n + decided);
      showToast({ tone: "success", text });
    } catch (e) {
      showToast({ tone: "error", text: (e as Error).message || COPY.genericError });
    }
  }

  const total = handled + pending.length;
  const current = pairs.length === 0 ? queue[0] : undefined;
  const pair = pairs[0];

  if (loadError) return <Notice tone="error">{loadError}</Notice>;
  if (candidates === null) return <p className="text-muted py-10 text-center text-sm">Loading…</p>;

  const forms = (
    <>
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
            setHandled((n) => n + 1);
            showToast({ tone: "success", text: "Added." });
          }}
        />
      ) : null}
      {addingByHand ? (
        <ContributionForm
          initial={newContribution()}
          existing={contributions}
          ownerName={profile?.displayName ?? ""}
          onCancel={() => setAddingByHand(false)}
          onSave={async (c) => {
            await store.saveContribution(c);
            setAddingByHand(false);
            await reload();
            showToast({ tone: "success", text: "Added." });
          }}
        />
      ) : null}
    </>
  );

  const toastView = toast ? (
    <div
      role="status"
      className={`fixed inset-x-4 top-20 z-[60] mx-auto max-w-md rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${toast.tone === "success" ? "border-sage/30 bg-sage-soft text-sage" : "border-danger/30 bg-danger-soft text-danger"}`}
    >
      {toast.text}
    </div>
  ) : null;

  if (editing || addingByHand) {
    return (
      <div className="pb-6">
        {forms}
        {toastView}
      </div>
    );
  }

  // Everything decided (or nothing was found).
  if (!pair && !current) {
    return (
      <div className="flex min-w-0 flex-1 flex-col" id="review">
        <div className="space-y-6 pb-6">
          {contributions.length > 0 ? (
            <div>
              <h2 className="font-serif text-2xl font-semibold">All reviewed</h2>
              <p className="text-muted mt-1 text-sm">
                {contributions.length} {contributions.length === 1 ? "contribution is" : "contributions are"} in your catalog.
              </p>
            </div>
          ) : (
            <EmptyState title="Nothing to review">Search again with another place or period, or add something by hand.</EmptyState>
          )}

          <div className="border-line bg-card rounded-2xl border p-4 text-sm">
            <p className="font-semibold">Not everything lives online</p>
            <p className="text-muted mt-1">Talks, workshops and events you organized don&apos;t show up in a feed. Add them with a link.</p>
            <Button className="mt-3" onClick={() => setAddingByHand(true)}>
              + Add a talk, workshop or event
            </Button>
          </div>

          {later.length > 0 || rejected.length > 0 ? (
            <div className="space-y-2">
              {later.length > 0 ? (
                <Button
                  variant="ghost"
                  onClick={() => setShowList(showList === "later" ? null : "later")}
                  aria-expanded={showList === "later"}
                >
                  {later.length} to decide later
                </Button>
              ) : null}
              {rejected.length > 0 ? (
                <Button
                  variant="ghost"
                  onClick={() => setShowList(showList === "rejected" ? null : "rejected")}
                  aria-expanded={showList === "rejected"}
                >
                  {rejected.length} skipped
                </Button>
              ) : null}
              {showList ? (
                <ul className="space-y-2">
                  {(showList === "later" ? later : rejected).map((c) => (
                    <li key={c.id} className="border-line bg-card flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2 text-sm">
                      <span className="min-w-0 flex-1 break-words">{c.title}</span>
                      <Button
                        variant="ghost"
                        onClick={() => void act(() => store.setCandidateState(c.id, "pending"), "Back in the review.", 0)}
                      >
                        {showList === "later" ? "Review now" : "Bring it back"}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
        {onContinue || nextHref ? (
          <ActionBar>
            {onContinue ? (
              <Button variant="primary" className={bigButton} disabled={contributions.length === 0} onClick={onContinue}>
                Continue
              </Button>
            ) : (
              <Link
                href={nextHref!}
                className="bg-accent hover:bg-accent-strong inline-flex min-h-12 w-full items-center justify-center rounded-lg px-4 text-base font-semibold text-white"
              >
                Next: open My page
              </Link>
            )}
          </ActionBar>
        ) : null}
        {toastView}
      </div>
    );
  }

  const position = Math.min(handled + 1, total);
  const progress = (
    <div className="mb-4">
      <div className="text-muted flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
        <span aria-live="polite">
          {position} of {total}
        </span>
        {bulkReady.length >= BULK_MIN ? (
          <button
            type="button"
            className="text-accent-strong min-h-11 max-w-full cursor-pointer text-left font-semibold break-words hover:underline"
            onClick={() => {
              if (window.confirm(`Add the ${bulkReady.length} that have no duplicates or warnings?`)) {
                void act(
                  async () => {
                    for (const c of bulkReady) await accept(c);
                  },
                  `Added ${bulkReady.length} contributions.`,
                  bulkReady.length,
                );
              }
            }}
          >
            Add the {bulkReady.length} with no warnings at once
          </button>
        ) : null}
      </div>
      <div className="bg-line mt-2 h-1.5 overflow-hidden rounded-full" aria-hidden>
        <div className="bg-sage h-full transition-[width]" style={{ width: `${(handled / Math.max(total, 1)) * 100}%` }} />
      </div>
    </div>
  );

  if (pair) {
    const { a, b, detail } = pair;
    return (
      <div className="flex min-w-0 flex-1 flex-col" id="review">
        <div className="pb-6">
          {progress}
          <section
            aria-labelledby="pair-heading"
            className="border-accent/30 bg-accent-soft/40 min-w-0 space-y-4 rounded-3xl border p-4 sm:p-5"
          >
            <div>
              <h2 id="pair-heading" className="font-serif text-xl font-semibold">
                Same thing in two places?
              </h2>
              <p className="text-muted mt-1 text-sm">
                An article posted on your blog and on another site, for example. Keep it once, with both links.
              </p>
              <p className="text-muted mt-1 text-xs">{detail}</p>
            </div>
            <div className="grid gap-3">
              <Side label="Found" item={{ ...a, category: categoryOf(a) }} />
              <Side label="Also found" item={{ ...b, category: categoryOf(b) }} />
            </div>
          </section>
        </div>
        <ActionBar>
          <Button
            variant="primary"
            className={bigButton}
            onClick={() =>
              void act(
                async () => {
                  await accept(a, { ...toContribution(a, categoryOf(a)), urls: mergeUrls(a.urls, b.urls) });
                  await store.setCandidateState(b.id, "merged");
                },
                "Added once, with both links.",
                2,
              )
            }
          >
            Same thing: add it once
          </Button>
          <Button className={bigButton} onClick={() => setDistinct((d) => new Set(d).add(`${a.id}|${b.id}`))}>
            They&apos;re different
          </Button>
        </ActionBar>
        {toastView}
      </div>
    );
  }

  const c = current!;
  const dupes = duplicatesOf.get(c.id) ?? [];
  const category = categoryOf(c);
  const hints = reviewHints({ ...c, category });
  return (
    <div className="flex min-w-0 flex-1 flex-col" id="review">
      <div className="pb-6">
        {progress}
        <article key={c.id} className="border-line bg-card min-w-0 space-y-3 rounded-3xl border p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <CategoryChip category={category} github={c.sourcePlatform === "github"} />
            {dateLabel(c) ? <span className="text-muted">{dateLabel(c)}</span> : null}
            <span className="text-muted text-xs">{originLabel(c)}</span>
          </div>
          <h2 className="font-serif text-xl leading-snug font-semibold break-words sm:text-2xl">{c.title}</h2>
          {c.description ? <p className="text-ink/85 text-[15px] break-words">{c.description}</p> : null}
          <SourceLinks contribution={c} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
            <label className="text-sm">
              <span className="text-muted mr-2">Category</span>
              <select
                value={category}
                onChange={(e) => setCategories((m) => ({ ...m, [c.id]: e.target.value as Category }))}
                className="border-line min-h-10 max-w-full cursor-pointer rounded-lg border bg-white px-2 text-sm"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="text-accent-strong cursor-pointer text-sm font-semibold hover:underline"
              onClick={() => setEditing(c)}
            >
              Edit before adding
            </button>
          </div>
          {hints.map((h) => (
            <Notice key={h.code} tone="warning">
              {h.message}
            </Notice>
          ))}
          {dupes.length ? (
            <div className="bg-accent-soft/50 space-y-2 rounded-xl p-3 text-sm">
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
        </article>
      </div>
      <ActionBar>
        <Button variant="primary" className={bigButton} onClick={() => void act(() => accept(c), "Added to your catalog.")}>
          Add to my catalog
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button className="min-h-12" onClick={() => void act(() => store.setCandidateState(c.id, "later"), "Saved for later.")}>
            Decide later
          </Button>
          <Button
            className="min-h-12"
            onClick={() => void act(() => store.setCandidateState(c.id, "rejected"), "Skipped. You can bring it back at the end.")}
          >
            Not a contribution
          </Button>
        </div>
      </ActionBar>
      {toastView}
    </div>
  );
}
