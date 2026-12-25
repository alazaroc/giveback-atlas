"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { track } from "@/lib/analytics/client";
import { COPY } from "@/content/en";
import { reviewable } from "@/lib/dedupe/duplicates";
import { parseSinceYear } from "@/lib/import/period";
import { periodOptions, resolveWritingSource, type ResolvedSource } from "@/lib/import/sources";
import type { ImportResult } from "@/lib/import/types";
import { AccountStore } from "@/lib/store/accountStore";
import { ActionBar, bigButton } from "../wizard/WizardFrame";
import { Button, Field, Notice, inputClass } from "../ui";
import { useWorkspace } from "./WorkspaceContext";

const FORM_KEY = "giveback-import-form-v1";
const MAX_WRITING = 5;

interface FormState {
  github: string;
  writing: string[];
  since: number | null;
}

interface Outcome {
  label: string;
  ok: boolean;
  found: number;
  added: number;
  skipped: number;
  text: string;
}

function foundText(o: Pick<Outcome, "found" | "added" | "skipped">): string {
  const known = o.found - o.added - o.skipped;
  return [`${o.found} found`, known > 0 ? `${known} already in your list` : "", o.skipped ? `${o.skipped} skipped before` : ""]
    .filter(Boolean)
    .join(", ");
}

function loadForm(defaultSince: number): FormState {
  const empty = { github: "", writing: [""], since: defaultSince };
  try {
    const saved = JSON.parse(window.localStorage.getItem(FORM_KEY) ?? "null") as Partial<FormState> | null;
    if (!saved) return empty;
    const since = parseSinceYear(saved.since ?? defaultSince, new Date().getFullYear());
    return {
      github: typeof saved.github === "string" ? saved.github : "",
      writing: Array.isArray(saved.writing) && saved.writing.length ? saved.writing.slice(0, MAX_WRITING).map(String) : [""],
      since: since === undefined ? defaultSince : since,
    };
  } catch {
    return empty;
  }
}

/**
 * Step 1: every place at once (GitHub plus any blogs or profiles), one period for all of them, one button.
 * Results are counted per place; nothing is added until the person reviews it.
 */
export function SourcesStep({
  reviewHref,
  onImported,
  onContinue,
}: {
  reviewHref?: string;
  onImported?: () => void;
  /** Set inside the sign-up window: the search and the way forward live in its action bar. */
  onContinue?: () => void;
}) {
  const { store, contributions } = useWorkspace();
  const options = periodOptions();
  const defaultSince = options[0].value as number;
  const [form, setForm] = useState<FormState>(() => loadForm(defaultSince));
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [outcomes, setOutcomes] = useState<Outcome[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  /** True once the fields change after a search: the next action is searching again, not moving on. */
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    window.localStorage.setItem(FORM_KEY, JSON.stringify(form));
  }, [form]);

  const edit = (change: (f: FormState) => FormState) => {
    setDirty(true);
    setForm(change);
  };

  useEffect(() => {
    let cancelled = false;
    store
      .listCandidates()
      .then((c) => !cancelled && setPending(reviewable(c, contributions).length))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [store, outcomes, contributions]);

  const setWriting = (index: number, value: string) => edit((f) => ({ ...f, writing: f.writing.map((w, i) => (i === index ? value : w)) }));

  async function importOne(source: ResolvedSource): Promise<Outcome> {
    const base = { label: source.label, found: 0, added: 0, skipped: 0 };
    try {
      const response = await fetch("/api/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: source.type, input: source.input, sinceYear: form.since }),
      });
      const body = (await response.json()) as ImportResult & { error?: { code: string; message: string; retryAfterSeconds?: number } };
      if (!response.ok || body.error) {
        if (store instanceof AccountStore) {
          await store
            .recordImportError(
              source.type,
              source.input,
              body.error?.code === "rate_limited" ? "rate_limited" : "error",
              body.error?.message ?? "",
            )
            .catch(() => undefined);
        }
        return { ...base, ok: false, text: body.error?.message ?? COPY.genericError };
      }
      const skippedKeys = new Set((await store.listCandidates()).filter((c) => c.reviewState === "rejected").map((c) => c.canonicalKey));
      const skipped = body.items.filter((item) => skippedKeys.has(item.canonicalKey)).length;
      const fresh = reviewable(
        body.items.map((item) => ({ ...item, reviewState: "pending" })),
        contributions,
      );
      const added = await store.addCandidates(source.type, source.input, fresh);
      if (body.items.length) track("import_completed", source.type);
      const notes = [body.partial ? "We stopped at the limit for one search." : "", ...body.notes].filter(Boolean).join(" ");
      return { ...base, ok: true, found: body.items.length, added, skipped, text: notes };
    } catch (e) {
      console.error("import request failed", e);
      return { ...base, ok: false, text: "We couldn't reach the importer. Check your connection." };
    }
  }

  async function search(e: React.FormEvent) {
    e.preventDefault();
    const sources: ResolvedSource[] = [];
    const nextErrors: Record<number, string> = {};
    const github = form.github.trim();
    if (github) sources.push({ type: "github", input: github, label: `GitHub · ${github.replace(/^@/, "")}` });
    form.writing.forEach((raw, i) => {
      if (!raw.trim()) return;
      const resolved = resolveWritingSource(raw);
      if (resolved.ok) sources.push(resolved.source);
      else nextErrors[i] = resolved.error;
    });
    setErrors(nextErrors);
    setProblem(null);
    if (Object.keys(nextErrors).length) return;
    if (sources.length === 0) {
      setProblem("Add your GitHub username or at least one blog or profile address.");
      return;
    }
    setBusy(true);
    setDirty(false);
    setOutcomes(null);
    const results = await Promise.all(sources.map(importOne));
    setOutcomes(results);
    setBusy(false);
    onImported?.();
  }

  const added = outcomes?.reduce((n, o) => n + o.added, 0) ?? 0;
  const nothingNew =
    !!outcomes && outcomes.some((o) => o.found > 0) && pending === 0 && outcomes.every((o) => !o.ok || o.found === 0 || o.added === 0);
  const wide = form.since !== defaultSince;

  const canMoveOn = pending > 0 && !dirty && !busy;
  return (
    <section
      aria-labelledby="sources-heading"
      className={onContinue ? "flex flex-1 flex-col" : "border-line bg-card rounded-2xl border p-5 sm:p-6"}
    >
      <div className={onContinue ? "pb-6" : undefined}>
        <h2 id="sources-heading" className="font-serif text-2xl font-semibold">
          Where do you share your work?
        </h2>
        <p className="text-muted mt-1 text-sm">
          Fill in what applies, then search everything at once. We only read public pages, and nothing is added until you review it.
        </p>

        <form id="sources-form" className="mt-5 space-y-6" onSubmit={search} noValidate>
          <Field
            label="GitHub username"
            htmlFor="source-github"
            hint="Your public repositories and pull requests merged into other people's projects."
          >
            <input
              id="source-github"
              value={form.github}
              onChange={(e) => edit((f) => ({ ...f, github: e.target.value }))}
              placeholder="your-username"
              className={inputClass}
              autoComplete="off"
              spellCheck={false}
            />
          </Field>

          <fieldset>
            <legend className="text-sm font-semibold">Blogs and writing profiles</legend>
            <p className="text-muted mt-1 text-sm">
              Your own blog, or your profile on a platform: Medium, DEV, Hashnode, Substack. Use your personal address, like{" "}
              <span className="text-ink font-medium">medium.com/@your-name</span>, so we read only what you wrote.
            </p>
            <ul className="mt-3 space-y-2">
              {form.writing.map((value, i) => (
                <li key={i}>
                  <div className="flex gap-2">
                    <input
                      aria-label={`Blog or profile address ${i + 1}`}
                      aria-invalid={!!errors[i]}
                      aria-describedby={errors[i] ? `writing-error-${i}` : undefined}
                      value={value}
                      onChange={(e) => setWriting(i, e.target.value)}
                      placeholder={i === 0 ? "your-blog.com" : "dev.to/your-name"}
                      className={inputClass}
                      autoComplete="off"
                      spellCheck={false}
                    />
                    {form.writing.length > 1 ? (
                      <Button
                        variant="ghost"
                        aria-label={`Remove address ${i + 1}`}
                        onClick={() => edit((f) => ({ ...f, writing: f.writing.filter((_, j) => j !== i) }))}
                      >
                        ✕
                      </Button>
                    ) : null}
                  </div>
                  {errors[i] ? (
                    <p id={`writing-error-${i}`} className="text-danger mt-1 text-sm">
                      {errors[i]}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
            {form.writing.length < MAX_WRITING ? (
              <button
                type="button"
                className="text-accent-strong mt-2 cursor-pointer text-sm font-semibold hover:underline"
                onClick={() => edit((f) => ({ ...f, writing: [...f.writing, ""] }))}
              >
                + Add another address
              </button>
            ) : null}
          </fieldset>

          <fieldset>
            <legend className="text-sm font-semibold">How far back</legend>
            <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="How far back">
              {options.map((o) => (
                <label
                  key={String(o.value)}
                  className={`flex min-h-10 cursor-pointer items-center rounded-lg border px-4 text-sm font-semibold ${form.since === o.value ? "border-ink bg-ink text-paper" : "border-line bg-paper hover:border-ink"}`}
                >
                  <input
                    type="radio"
                    name="since"
                    className="sr-only"
                    checked={form.since === o.value}
                    onChange={() => edit((f) => ({ ...f, since: o.value }))}
                  />
                  {o.label}
                </label>
              ))}
            </div>
            {wide ? (
              <div className="mt-3">
                <Notice tone="warning">
                  Going further back can bring hundreds of items, and you review each one. Most people start with {defaultSince} and add
                  older work later.
                </Notice>
              </div>
            ) : null}
          </fieldset>

          {problem ? <Notice tone="error">{problem}</Notice> : null}
          {onContinue ? null : (
            <Button type="submit" variant="primary" disabled={busy} className="w-full sm:w-auto">
              {busy ? "Searching…" : "Find my contributions"}
            </Button>
          )}
        </form>

        {outcomes ? (
          <div className="border-line mt-6 border-t pt-5" aria-live="polite">
            <h3 className="font-semibold">What we found</h3>
            <ul className="mt-2 space-y-1.5 text-sm">
              {outcomes.map((o) => (
                <li key={o.label} className="flex flex-wrap gap-x-2">
                  <span aria-hidden className={o.ok ? "text-sage" : "text-danger"}>
                    {o.ok ? "✓" : "✕"}
                  </span>
                  <span className="font-semibold">{o.label}</span>
                  <span className="text-muted">{o.ok ? (o.found ? foundText(o) : "nothing in this period") : o.text}</span>
                  {o.ok && o.text ? <span className="text-muted w-full pl-5">{o.text}</span> : null}
                </li>
              ))}
            </ul>
            {nothingNew ? (
              <p className="mt-3 text-sm font-semibold">
                Nothing new to review. Everything we found is already in your list or was skipped before.
              </p>
            ) : null}
            {added === 0 && outcomes.every((o) => !o.ok) ? (
              <p className="text-muted mt-3 text-sm">Fix the addresses above and search again.</p>
            ) : null}
          </div>
        ) : null}

        {!onContinue && pending > 0 && reviewHref ? (
          <Link
            href={reviewHref}
            className="bg-accent hover:bg-accent-strong mt-5 inline-flex min-h-11 items-center rounded-xl px-5 font-semibold text-white"
          >
            Review {pending} {pending === 1 ? "contribution" : "contributions"} →
          </Link>
        ) : null}

        <div className="bg-paper-2 mt-6 rounded-xl p-4 text-sm">
          <p className="font-semibold">Not everything lives online</p>
          <p className="text-muted mt-1">
            Talks, workshops, events you organized and people you helped don&apos;t show up in a feed. You&apos;ll add them in the next
            step, with a link to each one.
          </p>
        </div>
      </div>
      {onContinue ? (
        <ActionBar>
          {canMoveOn ? (
            <Button variant="primary" className={bigButton} onClick={onContinue}>
              Review {pending} {pending === 1 ? "contribution" : "contributions"} →
            </Button>
          ) : (
            <Button type="submit" form="sources-form" variant="primary" className={bigButton} disabled={busy}>
              {busy ? "Searching…" : "Find my contributions"}
            </Button>
          )}
        </ActionBar>
      ) : null}
    </section>
  );
}
