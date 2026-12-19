/** localStorage keys shared by the trial (/try) and the account workspace. */
export const RESUME_KEY = "giveback-resume-path";
export const MIGRATION_PROGRESS_KEY = "giveback-sandbox-migration-v1";

/** Trial steps whose account page has another name. */
const TRIAL_TO_ACCOUNT: Record<string, string> = { "/try": "/dashboard/import", "/try/review": "/dashboard/import" };

/** Maps where the visitor was in the trial (/try/yearbook) to the same place in the account (/dashboard/yearbook). */
export function toDashboardPath(trialPath: string | null): string {
  if (!trialPath || !trialPath.startsWith("/try")) return "/dashboard";
  return TRIAL_TO_ACCOUNT[trialPath] ?? trialPath.replace(/^\/try/, "/dashboard");
}
