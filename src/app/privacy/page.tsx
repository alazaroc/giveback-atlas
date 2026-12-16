import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Giveback Yearbook stores, what becomes public and how to remove it.",
};

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "Private by default",
    body: [
      "Your profile, contributions, imports and yearbooks are private when you create them. Nothing is public until you tick the consent box and publish your profile.",
      "Drafts and hidden contributions never appear on your public profile, even after you publish it.",
    ],
  },
  {
    title: "What we store",
    body: [
      "Your email address, name and password (handled by the sign-in service; we never see your password).",
      "What you add or import: titles, descriptions, dates, your role, links and the source you imported from.",
      "Whether your profile and yearbooks are published, and when you gave consent.",
    ],
  },
  {
    title: "What becomes public when you publish",
    body: [
      "Your name, bio and affiliations, your country if you chose to share it (it appears on the Discover map), your approved and visible contributions with their links, the yearbooks you publish and only the numbers you choose to show.",
      "Your email address is never shown.",
      "Publishing makes your profile reachable by its link. Two more choices are separate: appearing in Discover, and letting search engines index your profile. When you publish they are offered pre-selected, and you can untick them before publishing or change them later. Until indexing is on, we ask search engines not to index your pages.",
    ],
  },
  {
    title: "Imports",
    body: [
      "We only read public pages: GitHub's public API, DEV's public API and the RSS or Atom feed you point us to. We never ask for access to private repositories and never infer private activity.",
      "Imported items are candidates until you review them. We don't invent contributions, numbers or links.",
      "Public results are cached for 15 minutes to respect the services' rate limits.",
    ],
  },
  {
    title: "The trial",
    body: [
      "If you try the app without an account, everything stays in your browser's local storage. Nothing you add is sent to our database.",
      "When you create an account from the trial, we copy the trial into your account and clear it from the browser only after everything was saved.",
    ],
  },
  {
    title: "Anonymous usage counts",
    body: [
      "To know whether the app is useful, we count a few steps, such as starting the trial, importing, previewing a yearbook, signing up, publishing, sharing a link or opening a resource.",
      "Each count has the step name, the day and a random id kept in your browser. Never your email, your account, your contributions, the links you open or your IP address.",
      "If your browser sends Do Not Track or Global Privacy Control, nothing is counted. There's no third-party analytics service.",
    ],
  },
  {
    title: "Your controls",
    body: [
      "Unpublish at any time: your public pages stop showing immediately.",
      "Export everything as JSON, or your public catalog as Markdown.",
      "Delete your account: we delete your profile, contributions, imports, yearbooks and sign-in account. This can't be undone.",
    ],
  },
  {
    title: "Infrastructure",
    body: [
      "The app runs on AWS Amplify (hosting, database and sign-in) in the EU (Ireland) region. Technical logs never include your password and are kept for a short time to operate the service.",
      "No advertising trackers and no analytics cookies. The only cookie is the one that keeps you signed in.",
      "Preview environments are for testing only and are closed to search engines.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="font-serif text-4xl font-semibold">Privacy</h1>
      <p className="text-ink/85 mt-4 text-lg">
        Your draft stays private. You choose which contributions and details are published. You can unpublish or remove them.
      </p>
      {SECTIONS.map((section) => (
        <section key={section.title} className="mt-10">
          <h2 className="font-serif text-2xl font-semibold">{section.title}</h2>
          {section.body.map((p) => (
            <p key={p} className="text-ink/85 mt-3">
              {p}
            </p>
          ))}
        </section>
      ))}
    </div>
  );
}
