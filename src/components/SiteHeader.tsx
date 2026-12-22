import Link from "next/link";
import { BRAND } from "@/content/en";
import { AccountMenu } from "./AccountMenu";

export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden>
        <rect x="3" y="5" width="26" height="22" rx="4" fill="var(--accent)" />
        <path d="M16 9v18M8 9h6M8 13h6M18 9h6M18 13h6" stroke="var(--paper)" strokeWidth="2" strokeLinecap="round" />
        <path d="M16 22.5s-4-2.4-4-5a2 2 0 0 1 4-.6 2 2 0 0 1 4 .6c0 2.6-4 5-4 5Z" fill="var(--paper)" />
      </svg>
      <span className="text-ink font-serif text-lg font-semibold tracking-tight">{BRAND.name}</span>
    </span>
  );
}

const LINKS = [
  { href: "/u/demo", label: "Example" },
  { href: "/discover", label: "Discover" },
  { href: "/try", label: "Try it" },
] as const;

export function SiteHeader() {
  return (
    <header className="border-line/80 bg-paper/90 sticky top-0 z-30 border-b backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="rounded-md" aria-label={`${BRAND.name} home`}>
          <Logo />
        </Link>
        <div className="ml-auto flex items-center gap-1 text-sm sm:gap-3">
          {/* Visitors see the three ways in; a signed-in person sees only their own menu. */}
          <span className="guest-only contents">
            <Link href="/u/demo" className="text-ink hover:text-accent-strong hidden rounded-md px-2 py-2 font-medium sm:inline-block">
              Example
            </Link>
            <Link href="/discover" className="text-ink hover:text-accent-strong hidden rounded-md px-2 py-2 font-medium sm:inline-block">
              Discover
            </Link>
            <Link href="/try" className="text-ink hover:text-accent-strong hidden rounded-md px-2 py-2 font-medium sm:inline-block">
              Try it
            </Link>
          </span>
          <AccountMenu />
        </div>
      </nav>
      <nav aria-label="Main (mobile)" className="guest-only border-line/60 border-t sm:hidden">
        <ul className="mx-auto flex max-w-6xl justify-around px-2 text-sm font-medium">
          {LINKS.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="text-ink hover:text-accent-strong inline-flex min-h-11 items-center px-3">
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
