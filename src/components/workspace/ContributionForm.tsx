"use client";
import { useId, useMemo, useState } from "react";
import { CATEGORY_DESCRIPTIONS, CATEGORY_LABELS, ROLE_LABELS, URL_KIND_LABELS } from "@/content/en";
import { CATEGORY_RULES } from "@/lib/domain/categories";
import { canonicalKey } from "@/lib/dedupe/canonical";
import { DuplicateCompare } from "./DuplicateCompare";
import { FillFromLink, type LinkProposal } from "./FillFromLink";
import { findDuplicates, type DuplicateMatch } from "@/lib/dedupe/duplicates";
import { reviewHints } from "@/lib/domain/hints";
import { hasErrors, validateContribution, type FieldErrors } from "@/lib/domain/validate";
import { CATEGORIES, LIMITS, URL_KINDS, type Category, type Contribution, type ContributionUrl } from "@/lib/domain/types";
import { Button, Counter, Field, Notice, inputClass } from "../ui";

export function newContribution(category: Category = "articles_resources"): Contribution {
  const rule = CATEGORY_RULES[category];
  return {
    id: "",
    category,
    role: rule.defaultRole,
    title: "",
    description: "",
    firstPublishedAt: null,
    lastUpdatedAt: null,
    editorialStatus: "approved",
    visibility: "visible",
    provenance: "declared",
    verified: false,
    sourcePlatform: "manual",
    canonicalKey: "",
    urls: [{ url: "", kind: rule.defaultKind, isCanonical: true }],
  };
}

type Precision = "year" | "month" | "day";
const precisionOf = (v: string | null): Precision => (v?.length === 4 ? "year" : v?.length === 7 ? "month" : "day");

function DateInput({
  id,
  value,
  onChange,
  label,
}: {
  id: string;
  value: string | null;
  onChange: (v: string | null) => void;
  label: string;
}) {
  const [precision, setPrecision] = useState<Precision>(precisionOf(value));
  const type = precision === "year" ? "number" : precision === "month" ? "month" : "date";
  return (
    <div className="flex gap-2">
      <select
        aria-label={`${label}: precision`}
        value={precision}
        onChange={(e) => {
          const next = e.target.value as Precision;
          setPrecision(next);
          if (value)
            onChange(
              next === "year"
                ? value.slice(0, 4)
                : next === "month"
                  ? value.slice(0, 7).padEnd(7, "-01").slice(0, 7)
                  : value.length === 10
                    ? value
                    : null,
            );
        }}
        className={`${inputClass} w-28`}
      >
        <option value="day">Day</option>
        <option value="month">Month</option>
        <option value="year">Year</option>
      </select>
      <input
        id={id}
        type={type}
        min={type === "number" ? 1990 : undefined}
        max={type === "number" ? 2100 : undefined}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        className={inputClass}
      />
    </div>
  );
}

export function ContributionForm({
  initial,
  existing,
  onSave,
  onCancel,
  onMergeInto,
  inDialog = false,
  ownerName,
}: {
  initial: Contribution;
  existing: Contribution[];
  onSave: (c: Contribution) => Promise<void>;
  onCancel: () => void;
  onMergeInto?: (targetId: string, incoming: Contribution) => Promise<void>;
  /** The dialog already has the title and the frame. */
  inDialog?: boolean;
  /** When set, a new contribution can be filled from a link; it is the name looked for on the page. */
  ownerName?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState<Contribution>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const rule = CATEGORY_RULES[draft.category];
  const hints = useMemo(() => reviewHints(draft), [draft]);

  const update = (patch: Partial<Contribution>) => setDraft((d) => ({ ...d, ...patch }));
  const setUrl = (index: number, patch: Partial<ContributionUrl>) =>
    update({ urls: draft.urls.map((u, i) => (i === index ? { ...u, ...patch } : patch.isCanonical ? { ...u, isCanonical: false } : u)) });

  function fillFrom(proposal: LinkProposal) {
    const next = CATEGORY_RULES[proposal.category];
    update({
      category: proposal.category,
      role: proposal.role,
      title: proposal.title,
      firstPublishedAt: proposal.date ?? draft.firstPublishedAt,
      provenance: "url_sourced",
      sourcePlatform: "web",
      urls: [
        { url: proposal.url, kind: next.defaultKind, isCanonical: true },
        ...draft.urls.filter((u) => u.url.trim() && u.url !== proposal.url).map((u) => ({ ...u, isCanonical: false })),
      ],
    });
  }

  async function submit(force = false) {
    const urls = draft.urls.filter((u) => u.url.trim()).map((u) => ({ ...u, url: u.url.trim() }));
    if (urls.length && !urls.some((u) => u.isCanonical)) urls[0] = { ...urls[0], isCanonical: true };
    const primary = urls.find((u) => u.isCanonical)?.url ?? "";
    const candidate = { ...draft, urls, title: draft.title.trim(), canonicalKey: draft.canonicalKey || canonicalKey(primary) };
    const found = validateContribution(candidate);
    setErrors(found);
    if (hasErrors(found)) return;
    if (!draft.id) candidate.canonicalKey = canonicalKey(primary);

    const matches = findDuplicates(
      candidate,
      existing.filter((c) => c.id !== draft.id),
    );
    if (matches.length && !force) {
      setDuplicates(matches);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await onSave(candidate);
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className={inDialog ? "space-y-5" : "border-line bg-card space-y-5 rounded-2xl border p-5"}
      aria-labelledby={inDialog ? undefined : `${id}-title`}
      noValidate
    >
      {inDialog ? null : (
        <h2 id={`${id}-title`} className="font-serif text-2xl font-semibold">
          {draft.id ? "Edit contribution" : "Add a contribution"}
        </h2>
      )}

      {!draft.id && ownerName !== undefined ? <FillFromLink defaultName={ownerName} onFill={fillFrom} /> : null}

      <fieldset>
        <legend className="text-sm font-semibold">What kind of contribution is it?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORIES.map((category) => (
            <label
              key={category}
              className={`flex cursor-pointer flex-col rounded-xl border p-3 text-sm ${draft.category === category ? "border-accent bg-accent-soft/50" : "border-line"}`}
            >
              <span className="flex items-center gap-2 font-semibold">
                <input
                  type="radio"
                  name={`${id}-category`}
                  checked={draft.category === category}
                  onChange={() => {
                    const next = CATEGORY_RULES[category];
                    update({
                      category,
                      role: next.roles.includes(draft.role) ? draft.role : next.defaultRole,
                      urls: draft.urls.map((u, i) =>
                        i === 0 && !next.requiredKinds.includes(u.kind) ? { ...u, kind: next.defaultKind } : u,
                      ),
                    });
                  }}
                />
                {CATEGORY_LABELS[category]}
              </span>
              <span className="text-muted mt-1 text-xs">{CATEGORY_DESCRIPTIONS[category]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <Field label="Title" htmlFor={`${id}-t`} error={errors.title}>
          <input
            id={`${id}-t`}
            value={draft.title}
            maxLength={LIMITS.title + 20}
            onChange={(e) => update({ title: e.target.value })}
            className={inputClass}
            aria-invalid={!!errors.title}
            aria-describedby={errors.title ? `${id}-t-error` : undefined}
          />
        </Field>
        <Field label="Your role" htmlFor={`${id}-r`} error={errors.role}>
          <select
            id={`${id}-r`}
            value={draft.role}
            onChange={(e) => update({ role: e.target.value as Contribution["role"] })}
            className={inputClass}
          >
            {rule.roles.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field
        label="Short description"
        htmlFor={`${id}-d`}
        hint="What is it, and who can use it? One or two sentences."
        error={errors.description}
      >
        <textarea
          id={`${id}-d`}
          rows={3}
          value={draft.description}
          onChange={(e) => update({ description: e.target.value })}
          className={inputClass}
        />
        <Counter value={draft.description} max={LIMITS.description} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First published" htmlFor={`${id}-fp`} hint="As precise as you remember: a year is fine." error={errors.dates}>
          <DateInput
            id={`${id}-fp`}
            label="First published"
            value={draft.firstPublishedAt}
            onChange={(v) => update({ firstPublishedAt: v })}
          />
        </Field>
        <Field label="Last major update (optional)" htmlFor={`${id}-lu`}>
          <input
            id={`${id}-lu`}
            type="date"
            value={draft.lastUpdatedAt ?? ""}
            onChange={(e) => update({ lastUpdatedAt: e.target.value || null })}
            className={inputClass}
          />
        </Field>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Links people can follow</legend>
        <p className="text-muted text-xs">
          Needs at least one {rule.requiredKinds.map((k) => URL_KIND_LABELS[k].toLowerCase()).join(" or ")} link.
          {draft.category === "shared_apps" ? " For tools with private code, add the public app link only." : ""}
        </p>
        {draft.urls.map((u, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-[1fr_9rem_auto_auto] sm:items-center">
            <label className="sr-only" htmlFor={`${id}-u${index}`}>
              Link {index + 1}
            </label>
            <input
              id={`${id}-u${index}`}
              type="url"
              inputMode="url"
              placeholder="https://"
              value={u.url}
              onChange={(e) => setUrl(index, { url: e.target.value })}
              className={inputClass}
            />
            <select
              aria-label={`Link ${index + 1} type`}
              value={u.kind}
              onChange={(e) => setUrl(index, { kind: e.target.value as ContributionUrl["kind"] })}
              className={inputClass}
            >
              {URL_KINDS.map((k) => (
                <option key={k} value={k}>
                  {URL_KIND_LABELS[k]}
                </option>
              ))}
            </select>
            <label className="text-muted flex items-center gap-2 text-xs">
              <input type="radio" name={`${id}-canonical`} checked={u.isCanonical} onChange={() => setUrl(index, { isCanonical: true })} />
              Main link
            </label>
            {draft.urls.length > 1 ? (
              <Button
                variant="ghost"
                onClick={() => update({ urls: draft.urls.filter((_, i) => i !== index) })}
                aria-label={`Remove link ${index + 1}`}
              >
                Remove
              </Button>
            ) : (
              <span />
            )}
          </div>
        ))}
        {errors.urls ? <p className="text-danger text-sm font-medium">{errors.urls}</p> : null}
        {draft.urls.length < LIMITS.urlsPerContribution ? (
          <Button variant="ghost" onClick={() => update({ urls: [...draft.urls, { url: "", kind: "other", isCanonical: false }] })}>
            + Add another link
          </Button>
        ) : null}
      </fieldset>

      <div className="flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={draft.editorialStatus === "approved"}
            onChange={(e) => update({ editorialStatus: e.target.checked ? "approved" : "draft" })}
          />
          Approved (can appear on my profile)
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={draft.visibility === "hidden"}
            onChange={(e) => update({ visibility: e.target.checked ? "hidden" : "visible" })}
          />
          Hide from my public profile
        </label>
      </div>

      {hints.map((hint) => (
        <Notice key={hint.code} tone="warning">
          {hint.message}
        </Notice>
      ))}

      {duplicates.length > 0 ? (
        <div className="border-accent/40 bg-accent-soft/40 space-y-3 rounded-xl border p-4" role="alert">
          <p className="font-semibold">This might already be in your catalog:</p>
          <DuplicateCompare
            incoming={draft}
            matches={duplicates}
            existing={existing}
            renderActions={(target) =>
              onMergeInto ? (
                <Button variant="secondary" onClick={() => void onMergeInto(target.id, draft)}>
                  Add these links to the existing one
                </Button>
              ) : null
            }
          />
          <Button variant="ghost" onClick={() => void submit(true)}>
            It&apos;s a different one, save it too
          </Button>
        </div>
      ) : null}

      {saveError ? <Notice tone="error">{saveError}</Notice> : null}

      <div className="flex gap-3">
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
