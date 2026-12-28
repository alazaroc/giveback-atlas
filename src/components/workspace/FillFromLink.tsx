"use client";
import { useId, useState } from "react";
import { EXTRACT_COPY, EXTRACT_MESSAGES } from "@/content/en";
import type { Category, Role } from "@/lib/domain/types";
import { Button, Field, Notice, inputClass } from "../ui";

export interface LinkProposal {
  category: Category;
  role: Role;
  title: string;
  date: string | null;
  evidence: string;
  url: string;
}

/** Paste a page, get the form filled with what the page says, and see the words it was taken from. */
export function FillFromLink({ defaultName, onFill }: { defaultName: string; onFill: (proposal: LinkProposal) => void }) {
  const id = useId();
  const [url, setUrl] = useState("");
  const [name, setName] = useState(defaultName);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<string | null>(null);

  async function fill() {
    setBusy(true);
    setMessage(null);
    setEvidence(null);
    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: url.trim(), name: name.trim() }),
      });
      const data = (await response.json().catch(() => ({}))) as { proposal?: LinkProposal; error?: { message?: string } };
      if (data.proposal) {
        onFill(data.proposal);
        setEvidence(data.proposal.evidence);
      } else {
        setMessage(data.error?.message ?? EXTRACT_MESSAGES.unavailable);
      }
    } catch (error) {
      console.error("fill from link failed", (error as Error).message);
      setMessage(EXTRACT_MESSAGES.unavailable);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby={`${id}-h`} className="border-line bg-paper-2 space-y-3 rounded-xl border p-4">
      <h3 id={`${id}-h`} className="text-sm font-semibold">
        {EXTRACT_COPY.heading}
      </h3>
      <p className="text-muted text-xs">{EXTRACT_COPY.hint}</p>
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
        <Field label="Page link" htmlFor={`${id}-u`}>
          <input
            id={`${id}-u`}
            type="url"
            inputMode="url"
            placeholder="https://"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              // Inside the contribution form, Enter would save it: here it fills instead.
              if (e.key === "Enter") {
                e.preventDefault();
                if (url.trim() && name.trim().length >= 2) void fill();
              }
            }}
            className={inputClass}
          />
        </Field>
        <Field label={EXTRACT_COPY.nameLabel} htmlFor={`${id}-n`}>
          <input id={`${id}-n`} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <Button variant="secondary" disabled={busy || !url.trim() || name.trim().length < 2} onClick={() => void fill()}>
          {busy ? EXTRACT_COPY.working : EXTRACT_COPY.button}
        </Button>
      </div>
      {message ? <Notice tone="warning">{message}</Notice> : null}
      {evidence ? (
        <blockquote className="border-accent text-ink/85 border-l-4 pl-3 text-sm" data-testid="extract-evidence">
          <span className="text-muted block text-xs font-semibold">{EXTRACT_COPY.evidence}</span>“{evidence}”
        </blockquote>
      ) : null}
    </section>
  );
}
