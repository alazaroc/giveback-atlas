import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-serif text-3xl font-semibold">We couldn&apos;t find that page</h1>
      <p className="text-ink/85 mt-4">If you followed a profile link, it may be private or no longer published.</p>
      <Link href="/" className="bg-accent hover:bg-accent-strong mt-6 inline-flex rounded-xl px-5 py-3 font-semibold text-white">
        Go to the home page
      </Link>
    </div>
  );
}
