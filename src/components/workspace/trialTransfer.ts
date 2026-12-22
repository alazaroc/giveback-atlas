import { emptyProgress, migrateSandbox, type MigrationProgress, type MigrationReport } from "@/lib/store/migrateSandbox";
import type { AccountStore } from "@/lib/store/accountStore";
import type { SandboxStore } from "@/lib/store/sandboxStore";
import { MIGRATION_PROGRESS_KEY } from "@/lib/store/trialKeys";

function readProgress(userId: string): MigrationProgress {
  try {
    const saved = JSON.parse(window.localStorage.getItem(MIGRATION_PROGRESS_KEY) ?? "null") as MigrationProgress | null;
    return saved && saved.userId === userId ? saved : emptyProgress(userId);
  } catch {
    return emptyProgress(userId);
  }
}

/** Forgets the trial in this browser (and the progress of moving it). Only after everything was saved. */
export function clearTrial(sandbox: SandboxStore): void {
  sandbox.clear();
  window.localStorage.removeItem(MIGRATION_PROGRESS_KEY);
  window.localStorage.removeItem("giveback-wizard-step-v1");
}

/** Moves the browser-only trial into the account. Recoverable: a retry continues where the last attempt stopped. */
export async function transferTrial(sandbox: SandboxStore, account: AccountStore): Promise<MigrationReport> {
  const report = await migrateSandbox(sandbox.snapshot(), account, readProgress(account.userId), (progress) =>
    window.localStorage.setItem(MIGRATION_PROGRESS_KEY, JSON.stringify(progress)),
  );
  if (report.complete) clearTrial(sandbox);
  return report;
}
