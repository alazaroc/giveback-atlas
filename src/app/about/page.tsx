import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/content/en";

export const metadata: Metadata = { title: "About", description: "Why Giveback Yearbook exists and how it is built." };

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="font-serif text-4xl font-semibold">About {BRAND.name}</h1>
      <p className="text-ink/85 mt-6 text-lg">
        Most year-in-review tools count things: commits, streaks, followers, badges. They make busy years look impressive and quiet,
        generous years look small. {BRAND.name} does the opposite. It collects what you made available to others and gives each item a link
        someone can follow: a repository to reuse, an article to read, a talk to watch, an event to discover.
      </p>
      <h2 className="mt-10 font-serif text-2xl font-semibold">Principles</h2>
      <ul className="text-ink/85 mt-4 list-inside list-disc space-y-2">
        <li>No scores, rankings, streaks or popularity metrics. Counts are optional and off by default.</li>
        <li>Every public contribution links to the original resource.</li>
        <li>Private by default. Publishing needs your explicit consent, and you can unpublish or delete at any time.</li>
        <li>Imports are suggestions you review. Nothing is invented: no contributions, numbers or links.</li>
      </ul>
      <h2 className="mt-10 font-serif text-2xl font-semibold">How it&apos;s built</h2>
      <p className="text-ink/85 mt-4">
        A Next.js app on AWS Amplify, with Amplify&apos;s managed PostgreSQL, sign-in and Data API. Who can see what is enforced by
        row-level security in the database, not just in the interface. Shareable images are rendered on demand from the published data, so
        the same yearbook always produces the same image.
      </p>
      <p className="text-ink/85 mt-4">
        The code is open source under the MIT license on{" "}
        <a
          href="https://github.com/alazaroc/giveback-yearbook"
          className="text-accent-strong font-semibold underline"
          rel="noopener noreferrer"
        >
          GitHub
        </a>
        .
      </p>
      <p className="mt-10">
        <Link href="/u/demo" className="text-accent-strong font-semibold underline">
          Explore the demo profile →
        </Link>
      </p>
    </div>
  );
}
