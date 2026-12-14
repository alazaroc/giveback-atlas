"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-serif text-3xl font-semibold">Something went wrong</h1>
      <p className="text-ink/85 mt-4">Please try again. If it keeps happening, the service may be waking up.</p>
      <button type="button" onClick={reset} className="bg-accent hover:bg-accent-strong mt-6 rounded-xl px-5 py-3 font-semibold text-white">
        Try again
      </button>
    </div>
  );
}
