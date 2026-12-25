"use client";
import { useMemo, useState } from "react";
import { CATEGORY_LABELS, COPY } from "@/content/en";
import { mergeUrls } from "@/lib/dedupe/duplicates";
import { sortByDateDesc } from "@/lib/domain/publication";
import { CATEGORIES, type Category, type Contribution } from "@/lib/domain/types";
import { ContributionCard } from "../ContributionCard";
import { Button, EmptyState, Notice, Skeleton, inputClass } from "../ui";
import { ContributionForm, newContribution } from "./ContributionForm";
import Link from "next/link";
import { PendingBanner } from "./ProfilePanel";
import { ProfileCompleteness } from "./ProfileCompleteness";
import { SandboxBridge } from "./SandboxBridge";
import { useWorkspace } from "./WorkspaceContext";

type StatusFilter = "all" | "draft" | "public" | "hidden";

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
  const { store, basePath, contributions, loading, error, reload } = useWorkspace();
  const [editing, setEditing] = useState<Contribution | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "">("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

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
      await reload();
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

  if (loading) return <Skeleton />;
  if (error) return <Notice tone="error">{error}</Notice>;

  return (
    <div className="space-y-6">
      <SandboxBridge onDone={reload} />
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {editing ? null : <ProfileCompleteness compact />}

      {editing ? (
        <ContributionForm
          initial={editing}
          existing={contributions}
          onSave={save}
          onCancel={() => setEditing(null)}
          onMergeInto={mergeInto}
        />
      ) : (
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
      )}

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
              <div className="mt-2 flex flex-wrap gap-2">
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
                <Button
                  onClick={() =>
                    void act(
                      () => store.saveContribution({ ...c, visibility: c.visibility === "hidden" ? "visible" : "hidden" }),
                      c.visibility === "hidden" ? "Visible again." : "Hidden from your public profile.",
                    )
                  }
                >
                  {c.visibility === "hidden" ? "Show" : "Hide"}
                </Button>
                <Button
                  variant="ghost"
                  className="text-danger"
                  onClick={() => {
                    if (window.confirm(`Delete “${c.title}”? This can't be undone.`))
                      void act(() => store.deleteContribution(c.id), "Deleted.");
                  }}
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
