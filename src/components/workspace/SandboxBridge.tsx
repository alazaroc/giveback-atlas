"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccountStore } from "@/lib/store/accountStore";
import { emptyProgress, migrateSandbox, trialItemCount, type MigrationProgress, type MigrationReport } from "@/lib/store/migrateSandbox";
import { SandboxStore } from "@/lib/store/sandboxStore";
import { MIGRATION_PROGRESS_KEY as PROGRESS_KEY, RESUME_KEY, toDashboardPath } from "@/lib/store/trialKeys";
import { Button, Notice } from "../ui";
import { useWorkspace } from "./WorkspaceContext";

function readProgress(userId: string): MigrationProgress {
  try {
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY) ?? "null") as MigrationProgress | null;
    return saved && saved.userId === userId ? saved : emptyProgress(userId);
  } catch {
    return emptyProgress(userId);
  }
}

function resumePath(): string {
  return toDashboardPath(window.localStorage.getItem(RESUME_KEY));
}

/**
 * Brings the browser-only trial into the account. Recoverable: progress is saved after each step and
 * the trial is cleared only after every part was saved. Starts by itself right after signing up from the trial.
 */
export function SandboxBridge({ onDone }: { onDone: () => Promise<void> }) {
  const { store } = useWorkspace();
  const [sandbox] = useState(() => (typeof window === "undefined" ? null : new SandboxStore(window.localStorage)));
  const [count, setCount] = useState(() => (sandbox ? trialItemCount(sandbox.snapshot()) : 0));
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<MigrationReport | null>(null);
  const started = useRef(false);
  // Rendered only on the client (the workspace shows a skeleton while loading), so `window` is available.
  const [autoStart] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("from") === "try");

  const run = useCallback(async () => {
    if (!sandbox || !(store instanceof AccountStore)) return;
    setRunning(true);
    try {
      const result = await migrateSandbox(sandbox.snapshot(), store, readProgress(store.userId), (p) =>
        window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)),
      );
      setReport(result);
      if (result.complete) {
        sandbox.clear();
        window.localStorage.removeItem(PROGRESS_KEY);
        setCount(0);
      }
      await onDone();
    } finally {
      setRunning(false);
    }
  }, [sandbox, store, onDone]);

  useEffect(() => {
    if (autoStart && count > 0 && !started.current) {
      started.current = true;
      void run();
    }
  }, [autoStart, count, run]);

  if (!sandbox || !(store instanceof AccountStore)) return null;

  if (report?.complete) {
    return (
      <div
        className="border-sage/30 bg-sage-soft text-sage flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center"
        role="status"
      >
        <p className="flex-1 text-sm">
          Your trial is saved: {report.contributions} contributions{report.yearbooks ? `, ${report.yearbooks} yearbook` : ""}
          {report.candidates ? ` and ${report.candidates} candidates to review` : ""}. Nothing was lost.
        </p>
        <Link href={resumePath()} className="bg-sage self-start rounded-lg px-3 py-2 text-sm font-semibold text-white">
          Continue where you left off
        </Link>
      </div>
    );
  }
  if (count === 0) return null;

  return (
    <div className="border-sage/30 bg-sage-soft space-y-3 rounded-2xl border p-4">
      <p className="text-sage text-sm">
        {running
          ? "Saving your trial to your account…"
          : `You have ${count} ${count === 1 ? "item" : "items"} from your trial in this browser (contributions, candidates, profile details or yearbook). Save them to your account to keep them.`}
      </p>
      {report && !report.complete ? (
        <Notice tone="warning">
          <p>Some parts couldn&apos;t be saved yet. Your trial is still in this browser, so nothing is lost. Try again:</p>
          <ul className="mt-2 list-inside list-disc">
            {report.failures.map((f) => (
              <li key={f.item}>
                {f.item}: {f.message}
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => void run()} disabled={running}>
          {report ? "Try again" : "Save my trial"}
        </Button>
        <Button
          variant="ghost"
          disabled={running}
          onClick={() => {
            if (!window.confirm("Discard the trial in this browser? Your account is not affected.")) return;
            sandbox.clear();
            window.localStorage.removeItem(PROGRESS_KEY);
            setCount(0);
          }}
        >
          Discard trial
        </Button>
      </div>
    </div>
  );
}
