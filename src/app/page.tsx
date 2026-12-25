import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { DeletedNotice } from "@/components/DeletedNotice";
import { CATEGORY_DESCRIPTIONS, CATEGORY_LABELS, COPY, HOME, URL_KIND_LABELS } from "@/content/en";
import { DEMO_CONTRIBUTIONS } from "@/content/demo";
import { CategoryChip } from "@/components/ContributionCard";
import { HeroShowcase } from "@/components/HeroShowcase";
import { CATEGORY_ICONS, Icon, URL_KIND_ICONS } from "@/components/Icon";
import { CATEGORIES } from "@/lib/domain/types";

const exampleFor = (category: (typeof CATEGORIES)[number]) => DEMO_CONTRIBUTIONS.find((c) => c.category === category)!;

export default function HomePage() {
  return (
    <>
      <Suspense>
        <DeletedNotice />
      </Suspense>
      <section className="paper-grain border-line overflow-x-clip border-b">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-6 sm:px-6 md:py-10 lg:grid-cols-[1.1fr_1fr] lg:items-start lg:gap-10">
          <div>
            <p className="text-accent-strong text-sm font-semibold tracking-wider uppercase">{HOME.hero.eyebrow}</p>
            <h1 className="text-ink mt-4 font-serif text-4xl leading-[1.05] font-semibold tracking-tight sm:text-6xl">
              {HOME.hero.headline}
            </h1>
            <p className="text-ink/90 mt-6 text-lg">{HOME.hero.lead}</p>
            <p className="text-muted mt-4 text-base">{HOME.hero.support}</p>
            <ul className="mt-8 grid gap-3 sm:grid-cols-3">
              {HOME.hero.actions.map((action, index) => (
                <li key={action.href} className="flex">
                  <Link
                    href={action.href}
                    className={`flex min-h-12 w-full cursor-pointer flex-col justify-start gap-1 rounded-xl px-4 py-3 ${
                      index === 0
                        ? "bg-accent hover:bg-accent-strong text-white"
                        : "border-ink text-ink hover:bg-ink hover:text-paper border-2"
                    }`}
                  >
                    <span className="font-semibold">{action.label}</span>
                    <span className="text-sm opacity-90">{action.hint}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="text-muted mt-4 text-sm">{HOME.hero.microcopy}</p>
          </div>

          <HeroShowcase />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="experiences">
        <h2 id="experiences" className="text-ink font-serif text-3xl font-semibold sm:text-4xl">
          {HOME.experiences.heading}
        </h2>
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <article className="border-line bg-card flex min-w-0 flex-col rounded-3xl border p-6">
            <h3 className="font-serif text-2xl font-semibold">{HOME.experiences.profile.title}</h3>
            <p className="text-ink/85 mt-3">{HOME.experiences.profile.body}</p>
            <ul className="mt-5 space-y-2 text-sm">
              {DEMO_CONTRIBUTIONS.slice(0, 3).map((c) => (
                <li key={c.id} className="bg-paper flex min-w-0 items-center gap-2 rounded-xl px-3 py-2">
                  <CategoryChip category={c.category} compact />
                  <span className="truncate">{c.title}</span>
                </li>
              ))}
            </ul>
            <Link
              href="/u/demo"
              className="text-accent-strong mt-6 inline-flex items-center gap-2 self-start font-semibold hover:underline"
            >
              {HOME.experiences.profile.cta} <span aria-hidden>→</span>
            </Link>
          </article>
          <article className="border-line bg-card flex min-w-0 flex-col rounded-3xl border p-6">
            <h3 className="font-serif text-2xl font-semibold">{HOME.experiences.yearbook.title}</h3>
            <p className="text-ink/85 mt-3">{HOME.experiences.yearbook.body}</p>
            <Link href="/u/demo/2026" className="border-line mt-5 block overflow-hidden rounded-2xl border">
              <Image
                src="/u/demo/2026/image/landscape"
                alt="Example yearbook image from the demo profile: a favorite contribution, featured items and the profile link."
                width={1200}
                height={627}
                unoptimized
                className="h-auto w-full"
              />
            </Link>
            <Link
              href="/u/demo/2026"
              className="text-accent-strong mt-6 inline-flex items-center gap-2 self-start font-semibold hover:underline"
            >
              {HOME.experiences.yearbook.cta} <span aria-hidden>→</span>
            </Link>
          </article>
        </div>
        <p className="text-muted mt-6 max-w-3xl text-sm">{HOME.experiences.note}</p>
      </section>

      <section id="what-counts" className="border-line bg-paper-2/60 scroll-mt-20 border-y" aria-labelledby="what-counts-heading">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 id="what-counts-heading" className="font-serif text-3xl font-semibold sm:text-4xl">
            {HOME.whatCounts.heading}
          </h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CATEGORIES.map((category) => {
              const example = exampleFor(category);
              return (
                <li key={category} className="border-line bg-card flex flex-col rounded-2xl border p-5">
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-xl"
                    style={{ color: `var(--cat-${category})`, backgroundColor: `var(--cat-${category}-soft)` }}
                  >
                    <Icon name={CATEGORY_ICONS[category]} className="h-5 w-5" />
                  </span>
                  <h3 className="mt-3 text-lg font-semibold">{CATEGORY_LABELS[category]}</h3>
                  <p className="text-ink/80 mt-1 text-sm">{CATEGORY_DESCRIPTIONS[category]}</p>
                  <a
                    href={example.urls[0].url}
                    className="bg-paper hover:text-accent-strong mt-4 flex items-start gap-2 rounded-lg px-3 py-2 text-sm"
                  >
                    <Icon name={URL_KIND_ICONS[example.urls[0].kind]} className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      <span className="sr-only">Example: </span>
                      {example.title} <span className="text-muted text-xs">({COPY.demoBadge.toLowerCase()})</span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="exclusions">
        <div className="bg-ink text-paper grid gap-8 rounded-3xl p-8 md:grid-cols-[1fr_1fr] md:p-12">
          <div>
            <h2 id="exclusions" className="font-serif text-3xl font-semibold sm:text-4xl">
              {HOME.exclusions.heading}
            </h2>
            <p className="text-paper/85 mt-4">{HOME.exclusions.body}</p>
            <p className="text-accent-soft mt-6 font-serif text-2xl italic">{HOME.exclusions.statement}</p>
          </div>
          <div>
            <p className="text-paper/70 text-sm font-semibold tracking-wider uppercase">Not included</p>
            <ul className="mt-3 space-y-2">
              {HOME.exclusions.items.map((item) => (
                <li key={item} className="border-paper/15 flex gap-3 border-b pb-2">
                  <span aria-hidden className="text-accent-soft">
                    ✕
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <p className="text-paper/75 mt-4 text-sm">{HOME.exclusions.hackathonNote}</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6" aria-labelledby="sources">
        <h2 id="sources" className="font-serif text-3xl font-semibold sm:text-4xl">
          {HOME.sources.heading}
        </h2>
        <p className="text-ink/85 mt-4 max-w-3xl text-lg">{HOME.sources.body}</p>
        <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
          {HOME.sources.examples.map(({ verb, kind }) => (
            <li key={verb} className="border-line bg-card rounded-2xl border p-5">
              <Icon name={URL_KIND_ICONS[kind]} className="text-accent h-6 w-6" />
              <p className="mt-3 font-serif text-2xl font-semibold">{verb}</p>
              <p className="text-muted text-sm">{URL_KIND_LABELS[kind]} link</p>
            </li>
          ))}
        </ul>
        <p className="text-muted mt-4 text-sm">{HOME.sources.countsNote}</p>
      </section>

      <section className="border-line bg-paper-2/60 border-y" aria-labelledby="how">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 id="how" className="font-serif text-3xl font-semibold sm:text-4xl">
            {HOME.howItWorks.heading}
          </h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {HOME.howItWorks.steps.map((step, index) => (
              <li key={step.title} className="border-line bg-card rounded-2xl border p-6">
                <span className="text-accent font-serif text-4xl font-semibold">{index + 1}</span>
                <h3 className="mt-2 text-xl font-semibold">{step.title}</h3>
                <p className="text-ink/85 mt-2">{step.body}</p>
              </li>
            ))}
          </ol>
          <p className="text-muted mt-6 text-sm">{HOME.howItWorks.note}</p>
          <Link href="/try" className="text-accent-strong mt-4 inline-flex items-center gap-2 font-semibold hover:underline">
            Try it now, no account needed <span aria-hidden>→</span>
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6" aria-labelledby="closing">
        <h2 id="closing" className="font-serif text-3xl leading-tight font-semibold sm:text-5xl">
          {HOME.closing.heading}
        </h2>
        <p className="text-ink/85 mx-auto mt-5 max-w-2xl text-lg">{HOME.closing.body}</p>
        <Link
          href="/try"
          className="bg-accent hover:bg-accent-strong mt-8 inline-flex min-h-12 items-center justify-center rounded-xl px-8 font-semibold text-white"
        >
          {HOME.closing.cta}
        </Link>
      </section>
    </>
  );
}
