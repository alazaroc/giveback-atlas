/** localStorage keys shared by the trial (/try) and the account workspace. */
export const RESUME_KEY = "giveback-resume-path";
export const MIGRATION_PROGRESS_KEY = "giveback-sandbox-migration-v1";

/** Maps where the visitor was in the trial (/try/yearbook) to the same place in the account (/dashboard/yearbook). */
export function toDashboardPath(trialPath: string | null): string {
  if (!trialPath || !trialPath.startsWith("/try")) return "/dashboard";
  return trialPath.replace(/^\/try/, "/dashboard");
}
