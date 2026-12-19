"use client";
import { CandidateReview } from "@/components/workspace/CandidateReview";
import { ContributionsPanel } from "@/components/workspace/ContributionsPanel";

export default function Page() {
  return (
    <div className="space-y-10">
      <CandidateReview nextHref="/try/yearbook" />
      <section aria-labelledby="catalog-heading" className="space-y-4">
        <div>
          <h2 id="catalog-heading" className="font-serif text-2xl font-semibold">
            Your catalog
          </h2>
          <p className="text-muted text-sm">What you accepted, plus anything you add by hand.</p>
        </div>
        <ContributionsPanel />
      </section>
    </div>
  );
}
