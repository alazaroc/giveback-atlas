"use client";
import { track } from "@/lib/analytics/client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CATEGORY_LABELS, COPY } from "@/content/en";
import { findDuplicates, mergeUrls } from "@/lib/dedupe/duplicates";
import { reviewHints } from "@/lib/domain/hints";
import { CATEGORY_RULES } from "@/lib/domain/categories";
import { validateContribution } from "@/lib/domain/validate";
import { CATEGORIES, type Candidate, type Category, type Contribution } from "@/lib/domain/types";
import type { ImportResult, ImportType } from "@/lib/import/types";
import { AccountStore } from "@/lib/store/accountStore";
import { CategoryChip, SourceLinks } from "../ContributionCard";
import { Button, EmptyState, Field, Notice, inputClass } from "../ui";
import { ContributionForm } from "./ContributionForm";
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
    label: "DEV",
    placeholder: "your-username",
    hint: "Your published DEV articles. Crossposts keep the original article as the main link.",
  },
  {
    type: "rss",
    label: "Blog (RSS/Atom)",
    placeholder: "https://yourblog.com",
    hint: "Your blog address or its feed. We look for the feed and read titles, dates and summaries.",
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
const MAX_INPUT = 300;

/** `?type=github&input=noa` from the start page runs that import straight away. */
function importFromQuery(search: string): { type: ImportType; input: string } | null {
  const params = new URLSearchParams(search);
  const type = params.get("type") as ImportType | null;
  const input = (params.get("input") ?? "").trim().slice(0, MAX_INPUT);
  return type && IMPORT_TYPES.includes(type) && input ? { type, input } : null;
}

export function ImportPanel() {
  const { store, contributions, reload } = useWorkspace();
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

  async function runImport(t = type, value = input) {
    if (!value.trim()) {
      setResult({ tone: "error", text: "Enter a username or address first." });
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const response = await fetch("/api/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: t, input: value.trim() }),
      });
      const body = (await response.json()) as ImportResult & { error?: { code: string; message: string; retryAfterSeconds?: number } };
      if (!response.ok || body.error) {
        const wait = body.error?.retryAfterSeconds ? ` (about ${Math.ceil(body.error.retryAfterSeconds / 60)} min)` : "";
        if (store instanceof AccountStore)
          await store.recordImportError(
            t,
            value.trim(),
            body.error?.code === "rate_limited" ? "rate_limited" : "error",
            body.error?.message ?? "",
          );
        setResult({ tone: "error", text: `${body.error?.message ?? COPY.genericError}${wait}`, retry: true });
        return;
      }
      const added = await store.addCandidates(t, value.trim(), body.items);
      if (body.items.length) track("import_completed", t);
      const notes = body.notes.length ? ` ${body.notes.join(" ")}` : "";
      setResult({
        tone: body.items.length ? "success" : "info",
        text: body.items.length
          ? `Found ${body.items.length} public items; ${added} are new candidates to review.${body.partial ? " We stopped at the limit; you can add the rest by hand." : ""}${notes}`
          : `We didn't find public contributions there.${notes}`,
      });
      await loadCandidates();
    } catch (e) {
      console.error("import request failed", e);
      setResult({ tone: "error", text: "We couldn't reach the importer. Check your connection and try again.", retry: true });
    } finally {
      setBusy(false);
    }
  }

  const pending = candidates.filter((c) => c.reviewState === "pending");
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
      setResult({ tone: "success", text });
    } catch (e) {
      setResult({ tone: "error", text: (e as Error).message || COPY.genericError });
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
          <Field label={type === "rss" ? "Blog or feed address" : `${source.label} username`} htmlFor="import-input" hint={source.hint}>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="import-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={source.placeholder}
                className={inputClass}
                autoComplete="off"
              />
              <Button type="submit" variant="primary" disabled={busy} className="sm:w-48">
                {busy ? "Looking…" : "Find contributions"}
              </Button>
            </div>
          </Field>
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
                  <span className="font-semibold">{SOURCES.find((x) => x.type === s.type)?.label}</span>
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
            setResult({ tone: "success", text: "Added to your catalog." });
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
            <EmptyState title="Nothing to review">Import from a source above, or add contributions by hand.</EmptyState>
          </div>
        ) : (
          <ul className="mt-4 space-y-4">
            {pending.map((c) => {
              const dupes = duplicatesOf.get(c.id) ?? [];
              const category = categoryOf(c);
              const hints = reviewHints({ ...c, category });
              return (
                <li key={c.id} className="border-line bg-card rounded-2xl border p-4">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <CategoryChip category={category} />
                    {c.firstPublishedAt ? <span className="text-muted">{c.firstPublishedAt}</span> : null}
                    <span className="text-muted text-xs">
                      from {c.sourcePlatform === "devto" ? "DEV" : c.sourcePlatform === "rss" ? "your feed" : "GitHub"}
                    </span>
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
                    <div className="bg-accent-soft/50 mt-3 rounded-xl p-3 text-sm">
                      <p className="font-semibold">Possible duplicate</p>
                      {dupes.map((d) => {
                        const target = contributions.find((x) => x.id === d.id);
                        return (
                          <div key={d.id} className="mt-1 flex flex-wrap items-center gap-2">
                            <span>
                              {target?.title} <span className="text-muted">({d.detail})</span>
                            </span>
                            {target ? (
                              <Button
                                onClick={() =>
                                  void act(async () => {
                                    await store.saveContribution({ ...target, urls: mergeUrls(target.urls, c.urls) });
                                    await store.setCandidateState(c.id, "merged");
                                  }, "Links merged into the existing contribution.")
                                }
                              >
                                Merge links into it
                              </Button>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button variant="primary" onClick={() => void act(() => accept(c), "Added to your catalog.")}>
                      Accept
                    </Button>
                    <Button onClick={() => setEditing(c)}>Edit, then accept</Button>
                    <Button
                      variant="ghost"
                      onClick={() => void act(() => store.setCandidateState(c.id, "rejected"), "Skipped. It won't be suggested again.")}
                    >
                      Not a contribution
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {rejected.length > 0 ? (
          <div className="mt-6">
            <Button variant="ghost" onClick={() => setShowRejected((v) => !v)} aria-expanded={showRejected}>
              {showRejected ? "Hide" : "Show"} {rejected.length} skipped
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
                      Review again
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
