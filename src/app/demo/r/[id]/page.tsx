import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { COPY, ROLE_LABELS } from "@/content/en";
import { DEMO_CONTRIBUTIONS, demoContribution } from "@/content/demo";
import { CategoryChip } from "@/components/ContributionCard";

export function generateStaticParams() {
  return DEMO_CONTRIBUTIONS.map((c) => ({ id: c.id }));
}

export const dynamicParams = false;

export const metadata: Metadata = { title: "Demo resource", robots: { index: false, follow: false } };

/** Placeholder target for demo links, so the demo never points to a real person's work. */
export default async function DemoResourcePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = demoContribution(id);
  if (!item) notFound();
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <span className="bg-ink text-paper rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase">{COPY.demoBadge}</span>
      <div className="mt-4">
        <CategoryChip category={item.category} />
      </div>
      <h1 className="mt-3 font-serif text-3xl font-semibold">{item.title}</h1>
      <p className="text-muted mt-2 text-sm">{ROLE_LABELS[item.role]} · Noa Ferrer (fictional)</p>
      <p className="text-ink/85 mt-6 text-lg">{item.description}</p>
      <p className="border-line bg-paper-2 mt-8 rounded-2xl border border-dashed p-5 text-sm">
        In a real profile, this link opens the original resource: the repository, article, recording or event page. This one is a
        placeholder because the demo profile is fictional.
      </p>
      <Link href={`/u/demo#c-${item.id}`} className="text-accent-strong mt-6 inline-flex font-semibold hover:underline">
        ← Back to the demo profile
      </Link>
    </div>
  );
}
