"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { track } from "@/lib/analytics/client";
import { normalizeSlug, slugError } from "@/lib/domain/slug";
import { isPublicContribution } from "@/lib/domain/publication";
import type { AccountStore } from "@/lib/store/accountStore";
import type { MigrationReport } from "@/lib/store/migrateSandbox";
import { SandboxStore } from "@/lib/store/sandboxStore";
import { COUNTRY_CODES, COUNTRY_NAMES } from "@/lib/geo/countries.generated";
import { ActionBar, WizardFrame, bigButton } from "../wizard/WizardFrame";
import { Button, Field, Notice, inputClass } from "../ui";
import { transferTrial } from "./trialTransfer";
import { useWorkspace } from "./WorkspaceContext";

interface Done {
  published: boolean;
  slug: string;
  report: MigrationReport | null;
}

function readTrial() {
  try {
    const snapshot = new SandboxStore(window.localStorage).snapshot();
    return { name: snapshot.profile?.displayName ?? "", count: snapshot.contributions.filter(isPublicContribution).length };
  } catch {
    return { name: "", count: 0 };
  }
}

/**
 * The last step, right after signing up: your name and address, then publish (or keep it private). The trial
 * is moved into the account here, before the workspace opens, so nothing is left to save afterwards.
 */
export function ProfileSetup({ suggestedName }: { suggestedName: string }) {
  const { store, reload } = useWorkspace();
  const router = useRouter();
  const [trial] = useState(readTrial);
  const fromTrial = trial.count > 0;
  const [name, setName] = useState(trial.name || suggestedName);
  const [slug, setSlug] = useState("");
  const [touched, setTouched] = useState(false);
  const [country, setCountry] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const effectiveSlug = touched ? slug : normalizeSlug(name);

  async function submit(publish: boolean) {
    const invalid = slugError(effectiveSlug) ?? (name.trim() ? null : "Add your name.");
    setProblem(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      const account = store as AccountStore;
      await account.createProfile({ slug: effectiveSlug, displayName: name.trim() });
      if (country) {
        const created = await account.getProfile();
        if (created) await account.saveProfile({ ...created, country });
      }
      const report = fromTrial ? await transferTrial(new SandboxStore(window.localStorage), account) : null;
      if (publish) {
        await account.setPublished(true, { discoverable: true, allowIndexing: true });
        track("profile_published", "onboarding");
      }
      setDone({ published: publish, slug: effectiveSlug, report });
    } catch (e) {
      setProblem(
        (e as Error & { code?: string }).code === "WRITE_CONFLICT" ? "That address is taken. Try another one." : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  }

  async function open(path: string) {
    await reload();
    router.push(path);
  }

  if (done) {
    return (
      <WizardFrame step={fromTrial ? "Publish" : null}>
        <div className="flex flex-1 flex-col">
          <div className="space-y-4 pb-6">
            <h2 className="font-serif text-3xl font-semibold">{done.published ? "You're live" : "Your profile is ready"}</h2>
            {done.published ? (
              <p className="text-sm">
                Your public link is{" "}
                <a href={`/u/${done.slug}`} className="text-accent-strong font-semibold break-all underline">
                  /u/{done.slug}
                </a>
                . Share it anywhere.
              </p>
            ) : (
              <p className="text-sm">It&apos;s private. Publish it whenever you like from your profile.</p>
            )}
            {done.report && !done.report.complete ? (
              <Notice tone="warning">
                Some parts of your trial couldn&apos;t be saved yet. They are still in this browser, and your workspace will offer to try
                again.
              </Notice>
            ) : null}
          </div>
          <ActionBar>
            <Button variant="primary" className={bigButton} onClick={() => void open("/dashboard")}>
              Go to my profile
            </Button>
          </ActionBar>
        </div>
      </WizardFrame>
    );
  }

  return (
    <WizardFrame step={fromTrial ? "Publish" : null}>
      <form
        className="flex flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(fromTrial);
        }}
      >
        <div className="space-y-5 pb-6">
          <div>
            <h2 className="font-serif text-2xl font-semibold">
              {fromTrial ? "Choose your address and publish" : "Create your Giveback Profile"}
            </h2>
            <p className="text-muted mt-1 text-sm">
              {fromTrial
                ? `Your ${trial.count} ${trial.count === 1 ? "contribution is" : "contributions are"} saved with your account.`
                : "It stays private while you add contributions. You'll see a preview before you publish."}
            </p>
          </div>
          <Field label="Your name" htmlFor="onb-name">
            <input id="onb-name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} autoComplete="name" />
          </Field>
          <Field label="Profile address" htmlFor="onb-slug" hint={`Your public link will end in /u/${effectiveSlug || "your-name"}`}>
            <input
              id="onb-slug"
              value={effectiveSlug}
              onChange={(e) => {
                setTouched(true);
                setSlug(e.target.value.toLowerCase());
              }}
              className={inputClass}
              autoCapitalize="none"
              spellCheck={false}
            />
          </Field>
          <Field
            label="Where are you based?"
            htmlFor="onb-country"
            hint="Your country lights up on the Discover map. You can leave it empty."
          >
            <select
              id="onb-country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className={`${inputClass} cursor-pointer`}
            >
              <option value="">Choose your country</option>
              {COUNTRY_CODES.map((code) => (
                <option key={code} value={code}>
                  {COUNTRY_NAMES[code]}
                </option>
              ))}
            </select>
          </Field>
          {fromTrial ? (
            <ul className="text-muted list-inside list-disc space-y-1 text-sm">
              <li>Anyone with the link sees your name, country and the contributions you added, with their links. Nothing else.</li>
              <li>You appear in Discover and search engines can find you. You can turn both off.</li>
              <li>You can unpublish or delete everything at any time.</li>
            </ul>
          ) : null}
          {problem ? <Notice tone="error">{problem}</Notice> : null}
        </div>
        <ActionBar>
          {fromTrial ? (
            <>
              <Button type="submit" variant="primary" className={bigButton} disabled={busy}>
                {busy ? "Saving…" : "Publish my profile"}
              </Button>
              <Button className={bigButton} disabled={busy} onClick={() => void submit(false)}>
                Keep it private for now
              </Button>
            </>
          ) : (
            <Button type="submit" variant="primary" className={bigButton} disabled={busy}>
              {busy ? "Saving…" : "Create my profile"}
            </Button>
          )}
        </ActionBar>
      </form>
    </WizardFrame>
  );
}
