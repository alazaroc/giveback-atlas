"use client";
import Link from "next/link";
import { track } from "@/lib/analytics/client";
import { isPublicContribution } from "@/lib/domain/publication";
import { RESUME_KEY } from "@/lib/store/trialKeys";
import { COPY } from "@/content/en";
import { ProfilePreview } from "../ProfilePreview";
import { Button } from "../ui";
import { useWorkspace } from "./WorkspaceContext";

/** Trial step 4: one decision, create an account. Profile details (bio, photo, country) come after, in the account. */
export function TrialSaveStep() {
  const { contributions, profile } = useWorkspace();
  const count = contributions.filter(isPublicContribution).length;
  const startSignUp = () => {
    window.localStorage.setItem(RESUME_KEY, "/try/yearbook");
    track("signup_started", "trial-step");
  };
  return (
    <div className="space-y-6">
      <section aria-labelledby="look-heading" className="space-y-3">
        <h2 id="look-heading" className="font-serif text-2xl font-semibold">
          This is your Giveback Profile
        </h2>
        <p className="text-muted text-sm">What people will see when you publish it. Every item keeps its original link.</p>
        <ProfilePreview profile={{ displayName: profile?.displayName ?? "", bio: profile?.bio ?? "" }} contributions={contributions} />
      </section>
      <section aria-labelledby="save-heading" className="border-line bg-card mx-auto max-w-2xl rounded-2xl border p-6">
        <h2 id="save-heading" className="font-serif text-2xl font-semibold">
          Save it and get your link
        </h2>
        <ol className="text-ink/85 mt-4 list-inside list-decimal space-y-2 text-sm">
          <li>Create a free account with Google or your email.</li>
          <li>
            {count > 0 ? `Your ${count} ${count === 1 ? "contribution comes" : "contributions come"}` : "Everything you added comes"} with
            you, with your yearbook.
          </li>
          <li>Choose your address and publish. You can unpublish or delete it at any time.</li>
        </ol>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Link
            href="/sign-up?from=try"
            onClick={startSignUp}
            className="bg-accent hover:bg-accent-strong inline-flex min-h-11 items-center justify-center rounded-xl px-5 font-semibold text-white"
          >
            {COPY.saveTrialButton}
          </Link>
          <Link href="/sign-in?from=try" onClick={startSignUp} className="text-accent-strong text-sm font-semibold hover:underline">
            I already have an account
          </Link>
        </div>
        <div className="border-line mt-8 border-t pt-4">
          <Button
            variant="ghost"
            onClick={() => {
              if (window.confirm("Clear everything you added in this trial?")) {
                window.localStorage.removeItem("giveback-sandbox-v1");
                window.location.assign("/try");
              }
            }}
          >
            Clear the trial and start over
          </Button>
        </div>
      </section>
    </div>
  );
}
