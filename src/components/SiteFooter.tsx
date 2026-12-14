import Link from "next/link";
import { BRAND, FOOTER } from "@/content/en";
import { Logo } from "./SiteHeader";

export function SiteFooter() {
  return (
    <footer className="border-line bg-paper-2/60 mt-16 border-t">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.2fr_1fr]">
        <div>
          <Logo />
          <p className="text-muted mt-3 max-w-md text-sm">{FOOTER.privacyNote}</p>
          <p className="text-ink mt-4 font-serif italic">{BRAND.tagline}</p>
        </div>
        <nav aria-label="Footer">
          <ul className="grid grid-cols-2 gap-2 text-sm">
            {FOOTER.links.map((link) => (
              <li key={link.href}>
                {link.href.startsWith("http") ? (
                  <a href={link.href} className="text-ink underline-offset-4 hover:underline" rel="noopener noreferrer" target="_blank">
                    {link.label}
                  </a>
                ) : (
                  <Link href={link.href} className="text-ink underline-offset-4 hover:underline">
                    {link.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <p className="border-line/70 text-muted border-t py-4 text-center text-xs">
        Open source under the MIT license. Built on AWS Amplify.
      </p>
    </footer>
  );
}
