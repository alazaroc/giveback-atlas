import type { Metadata } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/Icon";

export const metadata: Metadata = {
  title: "Create your Giveback Profile",
  description: "Start with GitHub, a blog, or just a few links. You decide what becomes public.",
};

const STARTS: { icon: IconName; title: string; body: string; href: string; cta: string }[] = [
  {
    icon: "code",
    title: "Start with GitHub",
    body: "Your public repositories and pull requests merged into other people's projects. No commit counts, no stars, nothing private.",
    href: "/try/import",
    cta: "Use my GitHub username",
  },
  {
    icon: "book",
    title: "Start with a blog or DEV",
    body: "Articles from DEV or any blog with an RSS or Atom feed. Crossposts become one contribution with all its links.",
    href: "/try/import",
    cta: "Use my blog",
  },
  {
    icon: "link",
    title: "Start with a few links",
    body: "Talks you gave, events you organized, tools you share. Add them by hand in a minute each.",
    href: "/try/contributions",
    cta: "Add contributions by hand",
  },
];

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
            <Link
              href={start.href}
              className="bg-accent hover:bg-accent-strong mt-5 inline-flex min-h-11 items-center justify-center rounded-xl px-4 font-semibold text-white"
            >
              {start.cta}
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-muted mt-10 text-center text-sm">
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
