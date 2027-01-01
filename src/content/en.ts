import type { Category, Role, UrlKind } from "../lib/domain/types";

/**
 * All user-facing copy lives here (spec G5). Wording follows .kiro/specs/giveback-atlas/home_content.md.
 * A Spanish catalog can be added later with the same shape.
 */
export const BRAND = {
  name: "Giveback Atlas",
  tagline: "Celebrate what you shared. Inspire others to give back.",
  profileName: "Giveback Profile",
  yearbookName: "My Year of Giving Back",
} as const;

export const CATEGORY_LABELS: Record<Category, string> = {
  open_source_projects: "Open-source projects",
  open_source_collaborations: "Open-source collaborations",
  shared_apps: "Shared tools",
  articles_resources: "Articles & resources",
  talks_workshops: "Talks & workshops",
  community_events: "Community & events",
};

export const CATEGORY_DESCRIPTIONS: Record<Category, string> = {
  open_source_projects: "Code or reusable resources you created and shared.",
  open_source_collaborations: "Meaningful improvements to others' projects, such as merged PRs or published documentation.",
  shared_apps: "Publicly usable apps and tools, even when their source code is private.",
  articles_resources: "Tutorials, guides, videos and other educational resources.",
  talks_workshops: "Talks, webinars and workshops you've delivered.",
  community_events: "Events you organized or helped make happen.",
};

export const ROLE_LABELS: Record<Role, string> = {
  creator: "Creator",
  maintainer: "Maintainer",
  contributor: "Contributor",
  author: "Author",
  speaker: "Speaker",
  organizer: "Organizer",
  volunteer: "Volunteer",
};

export const URL_KIND_LABELS: Record<UrlKind, string> = {
  app: "App",
  repo: "Code",
  article: "Article",
  event: "Event page",
  recording: "Recording",
  slides: "Slides",
  other: "Link",
};

export const EXTRACT_MESSAGES = {
  invalid_input: "Paste a link and the name the page uses for you.",
  invalid_url: "Use a public https:// address.",
  rate_limited: "That's a lot of links in a short time. Try again in a few minutes.",
  nothing_found: "We couldn't find your part on that page, so nothing was filled in. You can still add it by hand.",
  unavailable: "Filling from a link isn't available right now. You can still add it by hand.",
} as const;

export const EXTRACT_COPY = {
  heading: "Fill from a link",
  hint: "Paste the page of a talk, event or article. We only use what the page says, and you check it before saving.",
  nameLabel: "Your name as it appears on the page",
  button: "Fill the form",
  working: "Reading the page…",
  evidence: "From the page:",
} as const;

export const LINK_HEALTH = {
  ok: (date: string) => `Link checked ${date}`,
  broken: (date: string) => `Link not responding on ${date}`,
  brokenShort: "Not responding",
} as const;

export const PROVENANCE_LABELS = {
  discovered: "Imported",
  url_sourced: "From a link",
  declared: "Added by you",
} as const;

export const HOME = {
  hero: {
    eyebrow: "A place to celebrate community contributions",
    headline: "What did you give back this year?",
    lead: "Not how many commits you pushed. Not how many certifications you earned. Not how many achievements you collected. What did you share with others?",
    support:
      "Gather the projects, articles, talks, tools and events you've contributed to. Give every resource a link people can follow, and turn your year into a story worth sharing.",
    actions: [
      {
        href: "/discover",
        label: "Discover",
        hint: "See what other people share: projects, articles, talks and events, each with its link.",
      },
      { href: "/u/demo", label: "See an example", hint: "Browse a finished profile and yearbook, with sample data." },
      { href: "/try", label: "Try it", hint: "Build your own with GitHub, a blog or a few links. No account needed." },
    ],
    microcopy: "Start with GitHub, a blog, or just a few links. You decide what becomes public.",
  },
  experiences: {
    heading: "More than a year in review",
    profile: {
      title: "Your Giveback Profile",
      body: "A living, searchable collection of what you've shared. Every public contribution has its own story and source links, so others can actually discover and use it. Keep it up to date all year.",
      cta: "See a sample profile",
    },
    yearbook: {
      title: "My Year of Giving Back",
      body: "Choose what mattered most. Tell your story, thank the people who made it possible, optionally include numbers, and create a shareable image and post.",
      cta: "Preview a yearbook",
    },
    note: "Both share one catalog that you review. The yearbook highlights a few items; the profile shows everything you approved.",
  },
  whatCounts: { heading: "What counts as giving back?" },
  exclusions: {
    heading: "This isn't a leaderboard.",
    body: "Your career milestones matter. But this space is about what you make available to others, not how busy or successful you look.",
    items: [
      "Certifications and courses completed",
      "Raw commit, issue or star counts",
      "Private workplace achievements",
      "Generic challenge participation",
      "Attending an event without helping run it",
      "Followers and social engagement as impact",
    ],
    hackathonNote:
      "A hackathon project counts only if it became a public, useful resource. Recognition programs can appear on your profile as affiliations, never as contributions.",
    statement: "There is no score for generosity.",
  },
  sources: {
    heading: "Share more than a number.",
    body: "An article someone can read. A repository someone can reuse. A talk someone can watch. An event someone can discover. Each contribution links back to the original resource.",
    examples: [
      { verb: "Read", kind: "article" },
      { verb: "Reuse", kind: "repo" },
      { verb: "Watch", kind: "recording" },
      { verb: "Join", kind: "event" },
    ] as { verb: string; kind: UrlKind }[],
    countsNote: "Counts are optional and off by default. Links come first.",
  },
  howItWorks: {
    heading: "How it works",
    steps: [
      { title: "Collect", body: "Import public GitHub projects, articles from DEV or RSS, or add contributions manually." },
      { title: "Curate", body: "Review imported candidates, merge duplicates, add descriptions and select what's public." },
      { title: "Share", body: "Publish a link-rich public profile or create an annual image and editable social post." },
    ],
    note: "No account needed to try it. Publishing requires an account and your explicit consent.",
  },
  closing: {
    heading: "The community has given us so much. What can we give back?",
    body: "Make useful work easier to find, celebrate the people and communities behind it, and encourage someone else to share what they know.",
    cta: "Start your Giveback Profile",
  },
} as const;

export const FOOTER = {
  links: [
    { href: "/about", label: "About" },
    { href: "/#what-counts", label: "What counts" },
    { href: "/privacy", label: "Privacy" },
    { href: "/u/demo", label: "Explore example" },
    { href: "/discover", label: "Discover people" },
    { href: "https://github.com/alazaroc/giveback-atlas", label: "GitHub" },
  ],
  privacyNote: "Your draft stays private. You choose which contributions and details are published. You can unpublish or remove them.",
} as const;

export const DISCOVER = {
  eyebrow: "Discover",
  heading: "People who give back, around the world",
  lead: "Find people who chose to be listed here, read what they shared and open the original projects, articles, talks and events.",
  caption: "Countries light up when someone listed here chooses to show their country.",
  empty: "Nobody has joined Discover yet. Be the first to light up your country.",
  emptyBody: "Discover only lists people who opt in. Meanwhile, see how a profile looks with the example below, or create yours.",
  noResults: "Nothing matches this search yet.",
  noResultsBody: "Try another word, category or period. Discover only lists people who opted in, so it grows as more people join.",
  periodLabel: "Period",
  periodRecent: "Last 12 months",
  periodAll: "All years",
  periodAllLink: "Look in every year",
  searchLabel: "Search people and contributions",
  searchPlaceholder: "Search a topic, e.g. serverless, accessibility, meetup",
  contributionsHeading: "Contributions",
  peopleHeading: "People",
  tabsLabel: "Discover view",
  countryLabel: "Country",
  allCountries: "All countries",
  clearCountry: "Remove country filter",
  exampleLabel: "Example profile with demo data",
  notShared: "Country not shared",
  ctaHeading: "Put your country on the map",
  ctaBody: "Create your profile and publish it. Listing you in Discover is offered when you publish, and showing your country is optional.",
} as const;

export const COPY = {
  demoBadge: "Demo data",
  demoBanner: "This is a fictional profile with demo data, so you can explore how a Giveback Profile works.",
  emptyCatalog: "Nothing here yet. Add your first contribution or import candidates from GitHub, DEV or a blog.",
  emptyFiltered: "No contributions match these filters.",
  emptySkipped: "Items you skip are listed here, so you can add them back.",
  skippedExplainer:
    "Skipped items are not in your catalog and we won't suggest them again on your next import. Hidden items stay in your catalog, just not public.",
  genericError: "Something went wrong. Please try again.",
  myPageIntro: "Your page shows everything you shared. Each year also gets its own page you can share.",
  accountDeleted: "Your account and all its data were deleted.",
  noScore: "No scores, no rankings. Just what you shared.",
} as const;
