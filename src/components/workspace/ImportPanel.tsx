"use client";
import { track } from "@/lib/analytics/client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY_LABELS, COPY } from "@/content/en";
import { findDuplicates, mergeUrls } from "@/lib/dedupe/duplicates";
import { reviewHints } from "@/lib/domain/hints";
import { CATEGORY_RULES } from "@/lib/domain/categories";
import { validateContribution } from "@/lib/domain/validate";
import { CATEGORIES, type Candidate, type Category, type Contribution } from "@/lib/domain/types";
import { splitEntries } from "@/lib/import/entries";
import type { ImportResult, ImportType } from "@/lib/import/types";
import { AccountStore } from "@/lib/store/accountStore";
import { CategoryChip, SourceLinks } from "../ContributionCard";
import { Button, EmptyState, Field, Notice, inputClass } from "../ui";
import { ContributionForm } from "./ContributionForm";
import { DuplicateCompare } from "./DuplicateCompare";
import Link from "next/link";
import { useWorkspace } from "./WorkspaceContext";

const SOURCES: { type: ImportType; label: string; placeholder: string; hint: string }[] = [
  {
    type: "github",
    label: "GitHub",
    placeholder: "your-username",
    hint: "Your public repositories and pull requests merged into other people's projects. Nothing private, no commit or star counts.",
  },
  {
    type: "devto",
    label: "DEV Community (dev.to)",
    placeholder: "your-username",
    hint: "Your published articles on dev.to. Crossposts keep the original article as the main link.",
  },
  {
    type: "rss",
    label: "Blog or feed (RSS/Atom)",
    placeholder: "https://yourblog.com",
    hint: "Any blog or feed: your own site, Medium, Hashnode, Substack, a YouTube channel feed. We look for the feed and read titles, dates and summaries.",
  },
];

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

type Source = Awaited<ReturnType<AccountStore["listImportSources"]>>[number];

const IMPORT_TYPES: ImportType[] = ["github", "devto", "rss"];
const MAX_INPUT = 600;
const PAGE_SIZE = 20;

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

/** `?type=github&input=noa` from the start page runs that import straight away. */
function importFromQuery(search: string): { type: ImportType; input: string } | null {
  const params = new URLSearchParams(search);
  const type = params.get("type") as ImportType | null;
  const input = (params.get("input") ?? "").trim().slice(0, MAX_INPUT);
  return type && IMPORT_TYPES.includes(type) && input ? { type, input } : null;
}

export function ImportPanel() {
  const { store, contributions, reload, basePath } = useWorkspace();
  // The workspace renders only in the browser, so `window` is available here.
  const [prefill] = useState(() => (typeof window === "undefined" ? null : importFromQuery(window.location.search)));
  const [type, setType] = useState<ImportType>(prefill?.type ?? "github");
  const [input, setInput] = useState(prefill?.input ?? "");
  const autoRan = useRef(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "success" | "error" | "info"; text: string; retry?: boolean } | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [categories, setCategories] = useState<Record<string, Category>>({});
  const [editing, setEditing] = useState<Candidate | null>(null);
  const [showRejected, setShowRejected] = useState(false);
  const [sources, setSources] = useState<Source[]>([]);
  const thisYear = new Date().getFullYear();
  const [since, setSince] = useState<number | null>(thisYear);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [showLater, setShowLater] = useState(false);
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
    if (store instanceof AccountStore) setSources(await store.listImportSources());
  }, [store]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([store.listCandidates(), store instanceof AccountStore ? store.listImportSources() : Promise.resolve([] as Source[])])
      .then(([c, s]) => {
        if (cancelled) return;
        setCandidates(c);
        setSources(s);
      })
      .catch((e: Error) => !cancelled && setResult({ tone: "error", text: e.message }));
    return () => {
      cancelled = true;
    };
  }, [store]);

  useEffect(() => {
    if (!prefill || autoRan.current) return;
    autoRan.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    void runImport(prefill.type, prefill.input);
    // Runs once for the prefilled import; runImport reads only its arguments and stable setters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  /** Reads one username or address. Returns a short outcome line for the summary. */
  async function importOne(t: ImportType, value: string): Promise<{ ok: boolean; text: string }> {
    try {
      const response = await fetch("/api/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: t, input: value, sinceYear: since }),
      });
      const body = (await response.json()) as ImportResult & { error?: { code: string; message: string; retryAfterSeconds?: number } };
      if (!response.ok || body.error) {
        const wait = body.error?.retryAfterSeconds ? ` (about ${Math.ceil(body.error.retryAfterSeconds / 60)} min)` : "";
        if (store instanceof AccountStore)
          await store.recordImportError(
            t,
            value,
            body.error?.code === "rate_limited" ? "rate_limited" : "error",
            body.error?.message ?? "",
          );
        return { ok: false, text: `${value}: ${body.error?.message ?? COPY.genericError}${wait}` };
      }
      const added = await store.addCandidates(t, value, body.items);
      if (body.items.length) track("import_completed", t);
      const notes = body.notes.length ? ` ${body.notes.join(" ")}` : "";
      return {
        ok: true,
        text: body.items.length
          ? `${value}: found ${body.items.length}, ${added} new to review.${body.partial ? " We stopped at the limit; narrow the period or add the rest by hand." : ""}${notes}`
          : `${value}: nothing public found${since ? ` since ${since}` : ""}.${notes}`,
      };
    } catch (e) {
      console.error("import request failed", e);
      return { ok: false, text: `${value}: we couldn't reach the importer. Check your connection.` };
    }
  }

  async function runImport(t = type, value = input) {
    const entries = splitEntries(value);
    if (entries.length === 0) {
      setResult({ tone: "error", text: "Enter a username or address first." });
      return;
    }
    setBusy(true);
    setResult(null);
    const outcomes: { ok: boolean; text: string }[] = [];
    for (const entry of entries) outcomes.push(await importOne(t, entry));
    await loadCandidates().catch((e: Error) => console.error("reload candidates", e));
    setShown(PAGE_SIZE);
    const failed = outcomes.some((o) => !o.ok);
    setResult({
      tone: failed ? "error" : outcomes.some((o) => /found [1-9]/.test(o.text)) ? "success" : "info",
      text: outcomes.map((o) => o.text).join(" "),
      retry: failed,
    });
    setBusy(false);
  }

  const pending = candidates.filter((c) => c.reviewState === "pending");
  const later = candidates.filter((c) => c.reviewState === "later");
  const rejected = candidates.filter((c) => c.reviewState === "rejected");
  const duplicatesOf = useMemo(() => {
    const map = new Map<string, ReturnType<typeof findDuplicates>>();
    for (const c of pending) map.set(c.id, findDuplicates(c, contributions));
    return map;
  }, [pending, contributions]);
  const categoryOf = (c: Candidate) => categories[c.id] ?? c.category;

  async function accept(candidate: Candidate, contribution = toContribution(candidate, categoryOf(candidate))) {
    const errors = validateContribution(contribution);
    if (Object.keys(errors).length) {
      setEditing(candidate);
      setResult({ tone: "info", text: "This one needs a small fix before it can be saved." });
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

  const bulkReady = pending.filter(
    (c) => (duplicatesOf.get(c.id) ?? []).length === 0 && reviewHints({ ...c, category: categoryOf(c) }).length === 0,
  );
  const source = SOURCES.find((s) => s.type === type)!;

  return (
    <div className="space-y-8">
      <section className="border-line bg-card rounded-2xl border p-5" aria-labelledby="import-heading">
        <h2 id="import-heading" className="font-serif text-2xl font-semibold">
          Find what you already shared
        </h2>
        <p className="text-muted mt-1 text-sm">
          We only read public pages. Results become candidates: nothing is added until you review it.
        </p>
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void runImport();
          }}
        >
          <div role="radiogroup" aria-label="Source" className="flex flex-wrap gap-2">
            {SOURCES.map((s) => (
              <button
                key={s.type}
                type="button"
                role="radio"
                aria-checked={type === s.type}
                onClick={() => setType(s.type)}
                className={`min-h-10 rounded-lg border px-4 text-sm font-semibold ${type === s.type ? "border-ink bg-ink text-paper" : "border-line bg-paper hover:border-ink"}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <Field
            label={type === "rss" ? "Blog or feed addresses" : `${source.label} usernames`}
            htmlFor="import-input"
            hint={`${source.hint} You can add several, separated by spaces or new lines.`}
          >
            <textarea
              id="import-input"
              value={input}
              rows={2}
              onChange={(e) => setInput(e.target.value)}
              placeholder={source.placeholder}
              className={inputClass}
              autoComplete="off"
              spellCheck={false}
            />
          </Field>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field
              label="How far back"
              htmlFor="import-since"
              hint="Starting with this year keeps the review short. You can widen it later."
            >
              <select
                id="import-since"
                value={since ?? "all"}
                onChange={(e) => setSince(e.target.value === "all" ? null : Number(e.target.value))}
                className={inputClass}
              >
                <option value={thisYear}>This year ({thisYear})</option>
                <option value={thisYear - 2}>Last 3 years (since {thisYear - 2})</option>
                <option value="all">Everything</option>
              </select>
            </Field>
            <Button type="submit" variant="primary" disabled={busy} className="sm:w-48">
              {busy ? "Looking…" : "Find contributions"}
            </Button>
          </div>
        </form>
        {result ? (
          <div className="mt-4 space-y-2">
            <Notice tone={result.tone}>{result.text}</Notice>
            {result.retry ? (
              <Button onClick={() => void runImport()} disabled={busy}>
                Try again
              </Button>
            ) : null}
          </div>
        ) : null}

        {sources.length > 0 ? (
          <div className="mt-6">
            <h3 className="text-sm font-semibold">Your sources</h3>
            <ul className="divide-line border-line mt-2 divide-y rounded-xl border">
              {sources.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                  <span className="font-semibold">{SOURCES.find((x) => x.type === s.type)?.label.split(" (")[0]}</span>
                  <span className="text-muted truncate">{s.username_or_url}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${s.status === "ok" ? "bg-sage-soft text-sage" : s.status === "error" || s.status === "rate_limited" ? "bg-danger-soft text-danger" : "bg-paper-2"}`}
                  >
                    {s.status === "rate_limited" ? "rate limited" : s.status}
                  </span>
                  {s.last_checked_at ? <span className="text-muted text-xs">checked {s.last_checked_at.slice(0, 10)}</span> : null}
                  <Button variant="ghost" className="ml-auto" disabled={busy} onClick={() => void runImport(s.type, s.username_or_url)}>
                    Check again
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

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
              Review candidates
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
                <span className="block">Everything you found is decided. Next, choose your highlights and write your story.</span>
                <Link
                  href={`${basePath}/yearbook`}
                  className="bg-accent hover:bg-accent-strong mt-3 inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-white"
                >
                  Next: create your yearbook
                </Link>
              </EmptyState>
            ) : (
              <EmptyState title="Nothing to review yet">Find your contributions above, or add them by hand.</EmptyState>
            )}
          </div>
        ) : (
          <ul className="mt-4 space-y-4">
            {pending.slice(0, shown).map((c) => {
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
                      <p className="font-semibold">Possible duplicate. Compare them, then decide:</p>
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
        )}
        {pending.length > shown ? (
          <div className="mt-4">
            <Button onClick={() => setShown((n) => n + PAGE_SIZE)}>
              Show {Math.min(PAGE_SIZE, pending.length - shown)} more ({pending.length - shown} left)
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
