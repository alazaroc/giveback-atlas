import type { Metadata } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/Icon";

export const metadata: Metadata = {
  title: "Create your Giveback Profile",
  description: "Start with GitHub, a blog, or just a few links. You decide what becomes public.",
};

interface Start {
  icon: IconName;
  title: string;
  body: string;
  cta: string;
  /** A one-field form that opens the trial import with this source already running. */
  importType?: "github" | "rss";
  label?: string;
  placeholder?: string;
  href?: string;
}

const STARTS: Start[] = [
  {
    icon: "code",
    title: "Start with GitHub",
    body: "Your public repositories and pull requests merged into other people's projects. No commit counts, no stars, nothing private.",
    importType: "github",
    label: "GitHub username",
    placeholder: "your-username",
    cta: "Find my contributions",
  },
  {
    icon: "book",
    title: "Start with your blog",
    body: "Articles from any blog with an RSS or Atom feed: your own site, Medium, Hashnode, Substack. Crossposts become one contribution with all its links.",
    importType: "rss",
    label: "Blog or feed address",
    placeholder: "https://your-blog.dev",
    cta: "Find my articles",
  },
  {
    icon: "link",
    title: "Start with a few links",
    body: "Talks you gave, events you organized, tools you share. Add them by hand in a minute each.",
    href: "/try/contributions",
    cta: "Add contributions by hand",
  },
];

const buttonClass =
  "bg-accent hover:bg-accent-strong mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 font-semibold text-white";

export default function CreatePage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
      <h1 className="font-serif text-4xl font-semibold sm:text-5xl">How would you like to start?</h1>
      <p className="text-ink/85 mt-4 max-w-2xl text-lg">
        Try everything without an account: your trial stays in this browser. Create an account when you want to keep it and publish.
      </p>
      <ul className="mt-10 grid gap-5 md:grid-cols-3">
        {STARTS.map((start) => (
          <li key={start.title} className="border-line bg-card flex flex-col rounded-3xl border p-6">
            <span className="bg-accent-soft text-accent-strong flex h-11 w-11 items-center justify-center rounded-xl">
              <Icon name={start.icon} className="h-5 w-5" />
            </span>
            <h2 className="mt-4 text-xl font-semibold">{start.title}</h2>
            <p className="text-ink/85 mt-2 flex-1 text-sm">{start.body}</p>
            {start.importType ? (
              <form action="/try/import" method="get" className="mt-5">
                <input type="hidden" name="type" value={start.importType} />
                <label htmlFor={`start-${start.importType}`} className="text-sm font-semibold">
                  {start.label}
                </label>
                <input
                  id={`start-${start.importType}`}
                  name="input"
                  required
                  placeholder={start.placeholder}
                  autoComplete="off"
                  className="border-line bg-paper focus:border-ink mt-1 min-h-11 w-full rounded-lg border px-3"
                />
                <button className={buttonClass}>{start.cta}</button>
              </form>
            ) : (
              <Link href={start.href!} className={`${buttonClass} mt-5`}>
                {start.cta}
              </Link>
            )}
          </li>
        ))}
      </ul>
      <p className="text-muted mx-auto mt-8 max-w-2xl text-center text-sm">
        Start with one and add the rest from the Import tab: GitHub, dev.to and as many blogs as you like all end up in the same catalog. We
        only read public pages, which is why there is no LinkedIn import: LinkedIn doesn&apos;t offer one. Add LinkedIn posts, talks and
        events by hand with their link.
      </p>
      <p className="text-muted mt-6 text-center text-sm">
        Ready to keep it?{" "}
        <Link href="/sign-up" className="text-accent-strong font-semibold underline">
          Create an account
        </Link>{" "}
        ·{" "}
        <Link href="/sign-in" className="text-accent-strong font-semibold underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
