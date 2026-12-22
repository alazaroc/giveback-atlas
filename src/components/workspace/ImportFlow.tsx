"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { WizardFrame } from "../wizard/WizardFrame";
import { ReviewDeck } from "./ReviewDeck";
import { SourcesStep } from "./SourcesStep";
import { useWorkspace } from "./WorkspaceContext";

/** Finding more contributions from the workspace: the same two steps as sign-up (search, then one by one), full screen. */
export function ImportFlow() {
  const { basePath } = useWorkspace();
  const router = useRouter();
  const params = useSearchParams();
  const [step, setStep] = useState<"find" | "review">(params.get("step") === "review" ? "review" : "find");
  const exit = `${basePath}/contributions`;
  return (
    <WizardFrame
      step={null}
      title={step === "find" ? "Find contributions" : "Review what we found"}
      exitHref={exit}
      onBack={step === "review" ? () => setStep("find") : undefined}
    >
      {step === "find" ? <SourcesStep onContinue={() => setStep("review")} /> : <ReviewDeck onContinue={() => router.push(exit)} />}
    </WizardFrame>
  );
}
