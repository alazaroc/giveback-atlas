"use client";
import Link from "next/link";
import { useEffect } from "react";

export const WIZARD_STEPS = ["Find", "Review", "Preview", "Account", "Publish"] as const;
export type WizardStepName = (typeof WIZARD_STEPS)[number];

/**
 * A full-screen window for the sign-up path: one step at a time, a way back, a way out, nothing else to navigate.
 * Phone first (safe areas, large targets) and centered on wide screens.
 */
export function WizardFrame({
  step,
  onBack,
  exitHref,
  wide = false,
  title = "Giveback Atlas",
  children,
}: {
  step: WizardStepName | null;
  /** Shown in the bar when the window is not one of the five sign-up steps. */
  title?: string;
  onBack?: () => void;
  exitHref?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const index = step ? WIZARD_STEPS.indexOf(step) : -1;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={step ? "Create your Giveback Profile" : title}
      className="bg-paper fixed inset-0 z-50 flex flex-col"
    >
      <header className="border-line border-b pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-2">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="hover:bg-paper-2 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-xl"
            >
              <span aria-hidden>←</span>
            </button>
          ) : (
            <span className="h-11 w-11" aria-hidden />
          )}
          <p className="flex-1 text-center text-sm font-semibold">
            {step ? (
              <>
                <span className="text-muted">
                  Step {index + 1} of {WIZARD_STEPS.length}
                </span>
                <span className="text-ink"> · {step}</span>
              </>
            ) : (
              title
            )}
          </p>
          {exitHref ? (
            <Link
              href={exitHref}
              aria-label="Leave"
              className="hover:bg-paper-2 flex h-11 w-11 items-center justify-center rounded-full text-xl"
            >
              <span aria-hidden>✕</span>
            </Link>
          ) : (
            <span className="h-11 w-11" aria-hidden />
          )}
        </div>
        {step ? (
          <ol className="mx-auto flex max-w-2xl gap-1.5 px-4 pb-2" aria-hidden>
            {WIZARD_STEPS.map((name, i) => (
              <li key={name} className={`h-1.5 flex-1 rounded-full ${i <= index ? "bg-accent" : "bg-line"}`} />
            ))}
          </ol>
        ) : null}
      </header>
      <div className="flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
        <div className={`mx-auto flex min-h-full w-full flex-col px-4 pt-6 ${wide ? "max-w-3xl" : "max-w-2xl"}`}>{children}</div>
      </div>
    </div>
  );
}

/** The step's actions, pinned to the bottom of the window so the next move is always in reach. */
export function ActionBar({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`border-line bg-paper/95 sticky bottom-0 z-10 mt-auto -mr-4 -ml-4 flex flex-col gap-2 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur ${className}`}
    >
      {children}
    </div>
  );
}

export const bigButton = "min-h-12 w-full text-base";
