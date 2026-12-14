import Link from "next/link";

/** Friendly state when the database can't answer (for example a paused free-plan backend). */
export function BackendPaused() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-serif text-3xl font-semibold">This page is taking a nap</h1>
      <p className="text-ink/85 mt-4">
        We couldn&apos;t load this profile right now. Please try again in a few minutes. The demo profile is always available.
      </p>
      <Link href="/u/demo" className="bg-accent hover:bg-accent-strong mt-6 inline-flex rounded-xl px-5 py-3 font-semibold text-white">
        Explore the demo profile
      </Link>
    </div>
  );
}
