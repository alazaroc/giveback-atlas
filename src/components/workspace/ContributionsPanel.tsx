"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CATEGORY_LABELS, COPY } from "@/content/en";
import { candidatesOf, mergeUrls } from "@/lib/dedupe/duplicates";
import { sortByDateDesc } from "@/lib/domain/publication";
import { CATEGORIES, type Candidate, type Category, type Contribution } from "@/lib/domain/types";
import { dateSpan } from "@/lib/site";
import { deleteContributionForgetting, skipContribution } from "@/lib/store/catalogDecisions";
import { CategoryChip, ContributionCard } from "../ContributionCard";
import { Button, Dialog, EmptyState, Notice, Skeleton, inputClass } from "../ui";
import { ContributionForm, newContribution } from "./ContributionForm";
import Link from "next/link";
import { PendingBanner } from "./MyPagePanel";
import { ProfileCompleteness } from "./ProfileCompleteness";
import { SandboxBridge } from "./SandboxBridge";
import { useWorkspace } from "./WorkspaceContext";

type StatusFilter = "all" | "draft" | "public" | "hidden" | "skipped";

type Status = "public" | "draft" | "hidden";

/** Hidden wins over draft: a hidden item never shows, whatever its review state. */
function statusOf(c: Pick<Contribution, "editorialStatus" | "visibility">): Status {
  if (c.visibility === "hidden") return "hidden";
  return c.editorialStatus === "approved" ? "public" : "draft";
}

/** The whole block is tinted by status; the label says it in words too, so color is never the only cue. */
const STATUS_STYLES: Record<Status, { block: string; text: string; label: string }> = {
  public: { block: "border-sage/30 bg-sage-soft", text: "text-sage", label: "Approved · on your public profile" },
  draft: { block: "border-amber/30 bg-amber-soft", text: "text-amber", label: "Draft · not public yet" },
  hidden: { block: "border-line bg-stone-soft", text: "text-muted", label: "Hidden · only you can see it" },
};

export function ContributionsPanel() {
  const { store, basePath, contributions, loading, error, reload, profile } = useWorkspace();
  const [editing, setEditing] = useState<Contribution | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "">("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [skipping, setSkipping] = useState<Contribution | null>(null);

  const loadCandidates = useCallback(() => store.listCandidates().then(setCandidates), [store]);
  useEffect(() => {
    void loadCandidates().catch(() => undefined);
  }, [loadCandidates, contributions]);

  const skipped = useMemo(() => candidates.filter((c) => c.reviewState === "rejected"), [candidates]);
  const skippedShown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return skipped.filter((c) => (!category || c.category === category) && (!q || `${c.title} ${c.description}`.toLowerCase().includes(q)));
  }, [skipped, query, category]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortByDateDesc(contributions).filter(
      (c) =>
        (!category || c.category === category) &&
        (status === "all" ||
          (status === "draft" && c.editorialStatus === "draft") ||
          (status === "hidden" && c.visibility === "hidden") ||
          (status === "public" && c.editorialStatus === "approved" && c.visibility === "visible")) &&
        (!q || `${c.title} ${c.description}`.toLowerCase().includes(q)),
    );
  }, [contributions, query, category, status]);

  async function act(action: () => Promise<unknown>, success: string) {
    try {
      await action();
      await Promise.all([reload(), loadCandidates()]);
      setMessage({ tone: "success", text: success });
    } catch (e) {
      setMessage({ tone: "error", text: (e as Error).message || COPY.genericError });
    }
  }

  async function save(c: Contribution) {
    await store.saveContribution(c);
    setEditing(null);
    await reload();
    setMessage({ tone: "success", text: "Saved." });
  }

  async function mergeInto(targetId: string, incoming: Contribution) {
    const target = contributions.find((c) => c.id === targetId);
    if (!target) return;
    await act(async () => {
      await store.saveContribution({
        ...target,
        urls: mergeUrls(
          target.urls,
          incoming.urls.filter((u) => u.url),
        ),
      });
      if (incoming.id && incoming.id !== targetId) await store.deleteContribution(incoming.id);
      setEditing(null);
    }, "Links added to the existing contribution.");
  }

  const showingSkipped = status === "skipped";

  if (loading) return <Skeleton />;
  if (error) return <Notice tone="error">{error}</Notice>;

  return (
    <div className="space-y-6">
      <SandboxBridge onDone={reload} />
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <ProfileCompleteness compact />

      <div className="space-y-3">
        <PendingBanner />
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="primary" className="min-h-12" onClick={() => setEditing(newContribution())}>
            + Add a talk, event or anything else
          </Button>
          <Link
            href={`${basePath}/import`}
            className="border-line bg-card hover:border-ink inline-flex min-h-12 items-center justify-center rounded-lg border px-4 text-sm font-semibold"
          >
            Find more on GitHub or your blog
          </Link>
        </div>
      </div>

      <div className="border-line bg-card grid gap-3 rounded-2xl border p-3 sm:grid-cols-[1fr_auto_auto_auto]">
        <label>
          <span className="sr-only">Search</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your catalog"
            className={inputClass}
          />
        </label>
        <label>
          <span className="sr-only">Category</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as Category | "")} className={inputClass}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} className={inputClass}>
            <option value="all">Any status</option>
            <option value="public">Approved and visible</option>
            <option value="draft">Drafts</option>
            <option value="hidden">Hidden</option>
            <option value="skipped">Skipped{skipped.length ? ` (${skipped.length})` : ""}</option>
          </select>
        </label>
        <Button
          variant="ghost"
          disabled={!query && !category && status === "all"}
          onClick={() => {
            setQuery("");
            setCategory("");
            setStatus("all");
          }}
        >
          Clear
        </Button>
      </div>

      {showingSkipped ? (
        <SkippedList
          items={skippedShown}
          onAddBack={(c) => void act(() => store.setCandidateState(c.id, "pending"), "Back in your review.")}
        />
      ) : (
        <>
          {!showingSkipped && skipped.length > 0 && status === "all" ? (
            <button
              type="button"
              className="text-muted hover:text-ink cursor-pointer text-sm underline"
              onClick={() => setStatus("skipped")}
            >
              {skipped.length} skipped
            </button>
          ) : null}
          {contributions.length === 0 ? (
            <EmptyState title="Your catalog is empty">{COPY.emptyCatalog}</EmptyState>
          ) : filtered.length === 0 ? (
            <EmptyState title={COPY.emptyFiltered} />
          ) : (
            <ul className="space-y-4" aria-label="Your contributions">
              {filtered.map((c) => (
                <li key={c.id} className={`rounded-2xl border p-3 ${STATUS_STYLES[statusOf(c)].block}`}>
                  <p className={`mb-2 px-1 text-xs font-semibold tracking-wide uppercase ${STATUS_STYLES[statusOf(c)].text}`}>
                    {STATUS_STYLES[statusOf(c)].label}
                  </p>
                  <ContributionCard contribution={c} showProvenance headingLevel={2} />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button onClick={() => setEditing(c)}>Edit</Button>
                    <Button
                      onClick={() =>
                        void act(
                          () => store.saveContribution({ ...c, editorialStatus: c.editorialStatus === "approved" ? "draft" : "approved" }),
                          c.editorialStatus === "approved" ? "Moved back to drafts." : "Approved.",
                        )
                      }
                    >
                      {c.editorialStatus === "approved" ? "Move to drafts" : "Approve"}
                    </Button>
                    <details className="relative">
                      <summary className="border-line bg-card hover:border-ink inline-flex min-h-11 cursor-pointer list-none items-center rounded-lg border px-4 text-sm font-semibold">
                        More
                      </summary>
                      <div className="border-line bg-card absolute z-10 mt-1 flex min-w-40 flex-col gap-1 rounded-xl border p-2 shadow-lg">
                        <Button
                          variant="ghost"
                          onClick={() =>
                            void act(
                              () => store.saveContribution({ ...c, visibility: c.visibility === "hidden" ? "visible" : "hidden" }),
                              c.visibility === "hidden" ? "Visible again." : "Hidden from your public profile.",
                            )
                          }
                        >
                          {c.visibility === "hidden" ? "Show" : "Hide"}
                        </Button>
                        {candidatesOf(
                          c,
                          candidates.filter((x) => x.reviewState !== "rejected"),
                        ).length > 0 ? (
                          <Button variant="ghost" onClick={() => setSkipping(c)}>
                            Skip
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          className="text-danger"
                          onClick={() => {
                            if (window.confirm(`Delete “${c.title}”? This can't be undone. An import may suggest it again.`))
                              void act(() => deleteContributionForgetting(store, c), "Deleted.");
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    </details>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {editing ? (
        <Dialog title={editing.id ? "Edit contribution" : "Add a contribution"} wide locked onClose={() => setEditing(null)}>
          <ContributionForm
            inDialog
            initial={editing}
            existing={contributions}
            onSave={save}
            onCancel={() => setEditing(null)}
            onMergeInto={mergeInto}
            ownerName={profile?.displayName ?? ""}
          />
        </Dialog>
      ) : null}

      {skipping ? (
        <Dialog title="Skip this contribution?" onClose={() => setSkipping(null)}>
          <p className="text-sm">“{skipping.title}” leaves your catalog and we won&apos;t suggest it again when you import.</p>
          <p className="text-muted mt-2 text-sm">
            Hidden keeps it in your catalog, just not public. Delete removes it and an import may suggest it again. You can add a skipped
            item back any time from the Skipped filter.
          </p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setSkipping(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const target = skipping;
                setSkipping(null);
                void act(() => skipContribution(store, target), "Skipped. We won't suggest it again.");
              }}
            >
              Skip it
            </Button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}

function SkippedList({ items, onAddBack }: { items: Candidate[]; onAddBack: (c: Candidate) => void }) {
  if (items.length === 0) return <EmptyState title="Nothing skipped">{COPY.emptySkipped}</EmptyState>;
  return (
    <>
      <p className="text-muted text-sm">{COPY.skippedExplainer}</p>
      <ul className="space-y-3" aria-label="Skipped contributions">
        {items.map((c) => {
          const link = c.urls.find((u) => u.isCanonical) ?? c.urls[0];
          return (
            <li key={c.id} className="border-line bg-stone-soft rounded-2xl border p-3">
              <p className="text-muted px-1 text-xs font-semibold tracking-wide uppercase">Skipped · not in your catalog</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 px-1 text-sm">
                <CategoryChip category={c.category} />
                {dateSpan(c) ? <span className="text-muted">{dateSpan(c)}</span> : null}
              </div>
              <h3 className="mt-1 px-1 font-semibold break-words">{c.title}</h3>
              {link && /^https?:\/\//i.test(link.url) ? (
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow ugc"
                  className="text-accent-strong mt-1 inline-block max-w-full cursor-pointer truncate px-1 text-sm underline"
                >
                  Source
                </a>
              ) : null}
              <div className="mt-2">
                <Button onClick={() => onAddBack(c)}>Add it back</Button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
