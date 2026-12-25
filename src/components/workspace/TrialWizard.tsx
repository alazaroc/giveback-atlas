"use client";
import { useCallback, useEffect, useState } from "react";
import { CATEGORY_LABELS } from "@/content/en";
import { isPublicContribution, visibleCounts } from "@/lib/domain/publication";
import { CATEGORIES, LIMITS, type Profile } from "@/lib/domain/types";
import { AuthForm } from "../AuthForm";
import { ProfilePreview } from "../ProfilePreview";
import { ActionBar, WIZARD_STEPS, WizardFrame, bigButton, type WizardStepName } from "../wizard/WizardFrame";
import { Button, Field, inputClass } from "../ui";
import { ReviewDeck } from "./ReviewDeck";
import { SourcesStep } from "./SourcesStep";
import { useWorkspace } from "./WorkspaceContext";

const STEP_KEY = "giveback-wizard-step-v1";
/** The trial window covers the first four steps; the fifth (Publish) happens right after signing up. */
const TRIAL_STEPS = WIZARD_STEPS.slice(0, 4);

function savedStep(): WizardStepName {
  const saved = window.localStorage.getItem(STEP_KEY);
  return TRIAL_STEPS.find((s) => s === saved) ?? "Find";
}

/** Which steps the visitor may be on: each one needs what the one before it produced. */
function reachable(step: WizardStepName, found: number, added: number): boolean {
  if (step === "Find") return true;
  if (step === "Review") return found > 0 || added > 0;
  return added > 0;
}

function PreviewStep({ onContinue }: { onContinue: () => void }) {
  const { store, profile, setProfile, contributions } = useWorkspace();
  const [name, setName] = useState(profile?.displayName ?? "");
  const counts = visibleCounts(contributions, Object.fromEntries(CATEGORIES.map((c) => [c, true])));
  const shown = profile?.countVisibility ?? {};

  const save = useCallback(
    async (next: Profile) => {
      await store.saveProfile(next);
      setProfile(next);
    },
    [store, setProfile],
  );

  if (!profile) return null;
  const count = contributions.filter(isPublicContribution).length;
  return (
    <div className="flex flex-1 flex-col">
      <div className="space-y-6 pb-6">
        <div>
          <h2 className="font-serif text-2xl font-semibold">This is your Giveback Profile</h2>
          <p className="text-muted mt-1 text-sm">
            What people will see once you publish it: {count} {count === 1 ? "contribution" : "contributions"}, each with its original link.
          </p>
        </div>
        <Field label="Your name" htmlFor="trial-name" hint="Shown at the top of your profile.">
          <input
            id="trial-name"
            value={name}
            maxLength={LIMITS.displayName}
            autoComplete="name"
            className={inputClass}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() !== profile.displayName && void save({ ...profile, displayName: name.trim() })}
          />
        </Field>
        <fieldset>
          <legend className="text-sm font-semibold">Numbers (optional, off by default)</legend>
          <p className="text-muted mt-1 text-xs">Show a plain count for a category. No totals, no charts, no rankings.</p>
          <div className="mt-2 grid gap-1 sm:grid-cols-2">
            {CATEGORIES.filter((c) => (counts[c] ?? 0) > 0).map((c) => (
              <label key={c} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={!!shown[c]}
                  onChange={(e) => void save({ ...profile, countVisibility: { ...shown, [c]: e.target.checked } })}
                />
                Show “{counts[c]} {CATEGORY_LABELS[c].toLowerCase()}”
              </label>
            ))}
          </div>
        </fieldset>
        <ProfilePreview profile={{ displayName: name.trim(), bio: profile.bio }} contributions={contributions} countVisibility={shown} />
      </div>
      <ActionBar>
        <Button
          variant="primary"
          className={bigButton}
          onClick={async () => {
            // The name is asked here once; it is saved before moving on so the last step already has it.
            if (name.trim() !== profile.displayName) await save({ ...profile, displayName: name.trim() });
            onContinue();
          }}
        >
          Looks good: save it with a free account
        </Button>
      </ActionBar>
    </div>
  );
}

function AccountStep() {
  const { profile, contributions } = useWorkspace();
  const [mode, setMode] = useState<"sign-up" | "sign-in">("sign-up");
  const count = contributions.filter(isPublicContribution).length;
  return (
    <div className="pb-6">
      <h2 className="font-serif text-2xl font-semibold">{mode === "sign-up" ? "Create your free account" : "Sign in"}</h2>
      <p className="text-muted mt-1 text-sm">
        {count} {count === 1 ? "contribution comes" : "contributions come"} with you. Next you choose your address and publish.
      </p>
      <AuthForm mode={mode} embedded trialName={profile?.displayName ?? ""} onSwitchMode={setMode} />
    </div>
  );
}

/**
 * The whole trial as one window with forced steps: find, review (one by one), preview, account.
 * You can go back a step, never jump ahead; the step is remembered, so closing the window loses nothing.
 */
export function TrialWizard() {
  const { store, contributions, loading } = useWorkspace();
  const [step, setStep] = useState<WizardStepName | null>(null);
  const [found, setFound] = useState(0);
  const added = contributions.length;

  const refreshFound = useCallback(async () => {
    const candidates = await store.listCandidates();
    setFound(candidates.filter((c) => c.reviewState !== "rejected").length);
  }, [store]);

  useEffect(() => {
    if (loading) return;
    void store.listCandidates().then((candidates) => {
      const n = candidates.filter((c) => c.reviewState !== "rejected").length;
      setFound(n);
      const wanted = savedStep();
      setStep(reachable(wanted, n, added) ? wanted : "Find");
    });
    // Only when the workspace has loaded: later changes move the step through go().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, store]);

  const go = useCallback(
    (next: WizardStepName) => {
      if (!reachable(next, found, added)) return;
      window.localStorage.setItem(STEP_KEY, next);
      setStep(next);
    },
    [found, added],
  );

  if (!step)
    return (
      <WizardFrame step="Find" exitHref="/">
        {null}
      </WizardFrame>
    );
  const previous = TRIAL_STEPS[TRIAL_STEPS.indexOf(step) - 1];
  return (
    <WizardFrame step={step} exitHref="/" onBack={previous ? () => go(previous) : undefined} wide={step === "Preview"}>
      {step === "Find" ? (
        <SourcesStep
          onImported={() => void refreshFound()}
          onContinue={() => {
            void refreshFound();
            setStep("Review");
            window.localStorage.setItem(STEP_KEY, "Review");
          }}
        />
      ) : null}
      {step === "Review" ? <ReviewDeck onContinue={() => go("Preview")} /> : null}
      {step === "Preview" ? <PreviewStep onContinue={() => go("Account")} /> : null}
      {step === "Account" ? <AccountStep /> : null}
    </WizardFrame>
  );
}
