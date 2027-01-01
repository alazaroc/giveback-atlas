import type { Contribution, Profile, Yearbook } from "../lib/domain/types";

/**
 * Fully synthetic demo profile (spec R-DEM). The person, projects and events are fictional.
 * Links point to placeholder pages on this site (/demo/r/<id>), so nothing leads to a real person's work.
 */
export const DEMO_SLUG = "demo";

export const DEMO_PROFILE: Profile = {
  slug: DEMO_SLUG,
  displayName: "Noa Ferrer",
  bio: "Backend developer and meetup co-organizer. I write about serverless, data and the small tools that make community events easier to run.",
  badges: ["Meetup co-organizer", "Open-source maintainer"],
  isPublished: true,
  countVisibility: { articles_resources: true, talks_workshops: true, community_events: true },
  country: null,
  discoverable: false,
  avatarVersion: 0,
  allowIndexing: false,
  githubLogin: null,
  linkedinHandle: null,
};

type DemoInput = Omit<Contribution, "editorialStatus" | "visibility" | "provenance" | "verified" | "canonicalKey" | "urls"> & {
  links: [Contribution["urls"][number]["kind"], string?][];
  provenance?: Contribution["provenance"];
};

function demo(input: DemoInput): Contribution {
  const { links, provenance, ...rest } = input;
  return {
    ...rest,
    editorialStatus: "approved",
    visibility: "visible",
    provenance: provenance ?? "declared",
    verified: false,
    canonicalKey: `demo:${input.id}`,
    urls: links.map(([kind, suffix], index) => ({
      url: `/demo/r/${input.id}${suffix ?? ""}`,
      kind,
      isCanonical: index === 0,
    })),
  };
}

export const DEMO_CONTRIBUTIONS: Contribution[] = [
  demo({
    id: "queue-kit",
    category: "open_source_projects",
    role: "creator",
    title: "queue-kit: tiny retry helpers for message queues",
    description:
      "A dependency-free library with backoff, dead-letter and idempotency helpers. Used it in three community apps before publishing it.",
    firstPublishedAt: "2026-02-11",
    lastUpdatedAt: "2026-10-02",
    sourcePlatform: "github",
    provenance: "discovered",
    links: [["repo"], ["other", "?docs"]],
  }),
  demo({
    id: "raffle-board",
    category: "open_source_projects",
    role: "creator",
    title: "Raffle board for meetups",
    description: "A projector-friendly raffle page that picks winners in front of everyone. Templates for three event formats.",
    firstPublishedAt: "2026-05-20",
    lastUpdatedAt: null,
    sourcePlatform: "github",
    provenance: "discovered",
    links: [["repo"], ["app", "?live"]],
  }),
  demo({
    id: "docs-fix-schema-validator",
    category: "open_source_collaborations",
    role: "contributor",
    title: "Clearer error messages in a schema validator",
    description: "Merged pull request that rewrites 14 validation errors so they say which field failed and why.",
    firstPublishedAt: "2026-03-08",
    lastUpdatedAt: null,
    sourcePlatform: "github",
    provenance: "discovered",
    links: [["repo"]],
  }),
  demo({
    id: "i18n-docs",
    category: "open_source_collaborations",
    role: "contributor",
    title: "Spanish translation of a CLI's getting-started guide",
    description: "Translated and reviewed the getting-started guide and the FAQ. The maintainers published it with the 4.2 release.",
    firstPublishedAt: "2025-11-14",
    lastUpdatedAt: null,
    sourcePlatform: "github",
    provenance: "discovered",
    links: [["repo"]],
  }),
  demo({
    id: "talk-picker",
    category: "shared_apps",
    role: "creator",
    title: "Talk Picker: call-for-papers voting for small meetups",
    description:
      "A free web app where organizers collect proposals and members vote anonymously. The code is private; the app is open to anyone.",
    firstPublishedAt: "2026-04-02",
    lastUpdatedAt: "2026-09-18",
    sourcePlatform: "manual",
    links: [["app"]],
  }),
  demo({
    id: "idempotency-guide",
    category: "articles_resources",
    role: "author",
    title: "Idempotency for people who just want retries to work",
    description: "A practical guide with three patterns and the bugs each one prevents. Includes a runnable example.",
    firstPublishedAt: "2026-01-19",
    lastUpdatedAt: "2026-06-03",
    sourcePlatform: "rss",
    provenance: "discovered",
    links: [["article"], ["article", "?crosspost"]],
  }),
  demo({
    id: "first-pr-checklist",
    category: "articles_resources",
    role: "author",
    title: "A checklist for your first open-source pull request",
    description: "What to read, what to ask and what to leave out. Written after mentoring a first-timers session.",
    firstPublishedAt: "2026-06-25",
    lastUpdatedAt: null,
    sourcePlatform: "devto",
    provenance: "discovered",
    links: [["article"]],
  }),
  demo({
    id: "data-video",
    category: "articles_resources",
    role: "author",
    title: "Video: modeling time series without a time-series database",
    description: "A 20-minute walkthrough with the sample dataset and notebook linked in the description.",
    firstPublishedAt: "2026-09-09",
    lastUpdatedAt: null,
    sourcePlatform: "manual",
    links: [["recording"], ["other", "?notebook"]],
  }),
  demo({
    id: "costs-post",
    category: "articles_resources",
    role: "author",
    title: "What our community website costs to run each month",
    description: "Real numbers, the three changes that cut them in half and the one that didn't work.",
    firstPublishedAt: "2025-10-07",
    lastUpdatedAt: null,
    sourcePlatform: "rss",
    provenance: "discovered",
    links: [["article"]],
  }),
  demo({
    id: "talk-retries",
    category: "talks_workshops",
    role: "speaker",
    title: "Talk: Retries, timeouts and the bugs between them",
    description: "Delivered at a regional developer conference. Slides and recording available.",
    firstPublishedAt: "2026-05-14",
    lastUpdatedAt: null,
    sourcePlatform: "manual",
    links: [["event"], ["slides", "?slides"], ["recording", "?video"]],
  }),
  demo({
    id: "workshop-first-api",
    category: "talks_workshops",
    role: "speaker",
    title: "Workshop: build your first API in 90 minutes",
    description: "Hands-on workshop for students. All exercises are public so anyone can follow it at home.",
    firstPublishedAt: "2026-10-21",
    lastUpdatedAt: null,
    sourcePlatform: "manual",
    links: [["event"], ["other", "?exercises"]],
  }),
  demo({
    id: "meetup-season",
    category: "community_events",
    role: "organizer",
    title: "Monthly developer meetup, spring season",
    description: "Co-organized four meetups with eleven local speakers, half of them first-time speakers.",
    firstPublishedAt: "2026-03-26",
    lastUpdatedAt: null,
    sourcePlatform: "manual",
    links: [["event"]],
  }),
  demo({
    id: "community-day-volunteer",
    category: "community_events",
    role: "volunteer",
    title: "Volunteer at a regional community day",
    description: "Ran the registration desk and the speaker room for 400 attendees.",
    firstPublishedAt: "2026-10-04",
    lastUpdatedAt: null,
    sourcePlatform: "manual",
    links: [["event"], ["recording", "?talks"]],
  }),
  demo({
    id: "hack-night",
    category: "community_events",
    role: "organizer",
    title: "Open-source hack night",
    description: "An evening to help newcomers land a first contribution. Five pull requests were merged that week.",
    firstPublishedAt: "2025-12-02",
    lastUpdatedAt: null,
    sourcePlatform: "manual",
    links: [["event"]],
  }),
];

export const DEMO_YEARBOOK: Yearbook = {
  year: 2026,
  headline: "A year of small tools and first-time speakers",
  narrative:
    "This year I tried to make things other people could pick up without asking me: a library I had copied between projects, a raffle page we kept rebuilding for every meetup, and a guide I wish I had read before my first pull request. The part I'm proudest of is the spring meetup season, where half of our speakers had never given a talk before.",
  acknowledgments: "the meetup co-organizers, every first-time speaker, and the maintainers who reviewed my pull requests patiently.",
  favoriteId: "meetup-season",
  featuredIds: ["meetup-season", "queue-kit", "idempotency-guide", "talk-retries", "raffle-board", "docs-fix-schema-validator"],
  countVisibility: { articles_resources: true, talks_workshops: true, community_events: true },
  linkedinDraft: "",
  hidden: false,
  revision: 1,
};

export function demoContribution(id: string): Contribution | undefined {
  return DEMO_CONTRIBUTIONS.find((c) => c.id === id);
}
