import { candidatesOf, staleCandidates } from "../dedupe/duplicates";
import type { Contribution } from "../domain/types";
import type { CatalogStore } from "./types";

/** Closes pending candidates that are already contributions, so no count or list keeps offering them. */
export async function resolveStaleCandidates(store: CatalogStore, contributions: Contribution[]): Promise<number> {
  const stale = staleCandidates(await store.listCandidates(), contributions);
  await Promise.all(stale.map((c) => store.setCandidateState(c.id, "merged")));
  return stale.length;
}

/** Skip: leaves the catalog and is remembered, so the next import does not suggest it again. */
export async function skipContribution(store: CatalogStore, contribution: Contribution): Promise<void> {
  const matches = candidatesOf(contribution, await store.listCandidates());
  if (matches.length === 0) throw new Error("There is nothing to remember for this one. Delete it instead.");
  await Promise.all(matches.map((c) => store.setCandidateState(c.id, "rejected")));
  await store.deleteContribution(contribution.id);
}

/** Delete: gone, and forgotten, so an import may suggest it again. */
export async function deleteContributionForgetting(store: CatalogStore, contribution: Contribution): Promise<void> {
  const matches = candidatesOf(contribution, await store.listCandidates());
  await store.deleteContribution(contribution.id);
  await Promise.all(matches.filter((c) => c.reviewState !== "rejected").map((c) => store.deleteCandidate(c.id)));
}
