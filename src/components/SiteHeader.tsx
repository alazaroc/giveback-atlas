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

type NavLink = { href: string; label: string };

/** What a visitor sees: Discover first, then the finished example, then the trial. */
const GUEST_LINKS: NavLink[] = [
  { href: "/discover", label: "Discover" },
  { href: "/u/demo", label: "Example" },
  { href: "/try", label: "Try it" },
];

/** What a signed-in person sees: the same Discover, then their own places. Account things live in the account menu. */
const MEMBER_LINKS: NavLink[] = [
  { href: "/discover", label: "Discover" },
  { href: "/dashboard/contributions", label: "Contributions" },
  { href: "/dashboard/yearbook", label: "Yearbook" },
];

const desktopLink = "text-ink hover:text-accent-strong hidden cursor-pointer rounded-md px-2 py-2 font-medium sm:inline-block";

function MobileRow({ links, audience }: { links: NavLink[]; audience: "guest-only" | "member-only" }) {
  return (
    <nav aria-label="Main (mobile)" className={`${audience} border-line/60 border-t sm:hidden`}>
      <ul className="mx-auto flex max-w-6xl justify-around px-2 text-sm font-medium">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="text-ink hover:text-accent-strong inline-flex min-h-11 cursor-pointer items-center px-3">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function SiteHeader() {
  return (
    <header className="border-line/80 bg-paper/90 sticky top-0 z-30 border-b backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="cursor-pointer rounded-md" aria-label={`${BRAND.name} home`}>
          <Logo />
        </Link>
        <div className="ml-auto flex items-center gap-1 text-sm sm:gap-3">
          {/* Known before the first paint (see AUTH_BOOT_SCRIPT): each audience gets its own links. */}
          <span className="guest-only contents">
            {GUEST_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className={desktopLink}>
                {link.label}
              </Link>
            ))}
          </span>
          <span className="member-only contents">
            {MEMBER_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className={desktopLink}>
                {link.label}
              </Link>
            ))}
          </span>
          <AccountMenu />
        </div>
      </nav>
      <MobileRow links={GUEST_LINKS} audience="guest-only" />
      <MobileRow links={MEMBER_LINKS} audience="member-only" />
    </header>
  );
}
