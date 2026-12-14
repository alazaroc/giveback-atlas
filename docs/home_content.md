# Giveback Yearbook — Home page content & editorial direction

**Version:** 1.0 — 2026-12-13
**Status:** Approved direction / draft copy. Adapt wording for layout and accessibility, but preserve meaning and exclusions.
**Default language:** English. Structure components so Spanish localization can be added later.
**Read together with:** `docs/product-brief.md`. The brief is authoritative for feature scope, data, privacy, and MVP priorities.

## Brand

- Product: **Giveback Yearbook**
- Core proposition: **Celebrate what you shared. Inspire others to give back.**
- Annual experience: **My Year of Giving Back**
- Evergreen experience: **My Giveback Profile**
- Identity: warm, inviting, genuinely community-centered; editorial and highly visual, not a stats/achievement dashboard.
- No rankings, competitive scoring, streaks, leaderboards, percentiles, fake 'impact' claims, or follower vanity metrics.
- Counts are optional and only describe categorized, user-approved items. URLs and the actual resources matter more than totals.

## 1. Hero

Eyebrow: `A place to celebrate community contributions`

Headline: `What did you give back this year?`

Lead: `Not how many commits you pushed. Not how many certifications you earned. Not how many achievements you collected. What did you share with others?`

Support: `Gather the projects, articles, talks, tools and events you've contributed to. Give every resource a link people can follow, and turn your year into a story worth sharing.`

Primary CTA: `Create your Giveback Profile`

Secondary CTA: `Explore an example`

Microcopy: `Start with GitHub, a blog, or just a few links. You decide what becomes public.`

## 2. Two experiences, one collection

Heading: `More than a year in review`

Card A — `Your Giveback Profile`
`A living, searchable collection of what you've shared. Every public contribution has its own story and source links, so others can actually discover and use it. Keep it up to date all year.`
CTA: `See a sample profile`

Card B — `Your Year of Giving Back`
`Choose what mattered most. Tell your story, thank the people who made it possible, optionally include numbers, and create a shareable image and post.`
CTA: `Preview a yearbook`

Note: These share a single user-reviewed contribution catalog. The yearbook highlights selected items; the public profile shows **all approved, visible** items.

## 3. What belongs here

Heading: `What counts as giving back?`

- `Open-source projects` — Code or reusable resources you created and shared.
- `Open-source collaborations` — Meaningful improvements to others' projects, such as merged PRs or published documentation.
- `Shared tools` — Publicly usable apps and tools, even when their source code is private.
- `Articles & resources` — Tutorials, guides, videos and other educational resources.
- `Talks & workshops` — Talks, webinars and workshops you've delivered.
- `Community & events` — Events you organized, hosted or helped make happen.

Use real, individually linked example entries, never invented impact numbers.

## 4. What is intentionally excluded

Heading: `This isn't a leaderboard.`

Copy: `Your career milestones matter. But this space is about what you make available to others, not how busy or successful you look.`

Exclusions: certifications, courses completed, raw commit/issue/star counts, private workplace achievements, generic challenge participation, passive event attendance, followers and social engagement as impact metrics.

A hackathon project can count **only if** it resulted in a public, useful resource. Personal recognition or community programs may appear as contextual profile affiliations, but never as contributions.

Do **not** create a separate "Mentoring & help" category in this MVP.

Statement: `There is no score for generosity.`

## 5. Show the sources, not just the statistics

Heading: `Share more than a number.`

Copy: `An article someone can read. A repository someone can reuse. A talk someone can watch. An event someone can discover. Each contribution links back to the original resource.`

Optional counts toggle label: `Show contribution counts` / `Hide contribution counts`.

Do not present all years or categories as a ranked chart. User-approved source links are primary.

## 6. How it works

1. `Collect` — Import public GitHub projects, articles from DEV.to or RSS, or add contributions manually.
2. `Curate` — Review imported candidates, merge duplicates, add descriptions and select what's public.
3. `Share` — Publish a link-rich public profile or create an annual image and editable social post.

No account required for sample/demo exploration. Publishing requires user account and explicit consent.

## 7. Closing CTA

Heading: `The community has given us so much. What can we give back?`

Copy: `Make useful work easier to find, celebrate the people and communities behind it, and encourage someone else to share what they know.`

Primary CTA: `Start your Giveback Profile`

Final brand line: `Celebrate what you shared. Inspire others to give back.`

## Footer / trust

Links: `About`, `What counts`, `Privacy`, `Explore example`, `GitHub` (once repository is public).

Privacy note: `Your draft stays private. You choose which contributions and details are published. You can unpublish or remove them.`

## UI and implementation guidance

- Mobile-first, accessible, fast, friendly and modern; high quality typography and editorial cards. Do not copy Spotify Wrapped, GitHub Wrapped or another brand's visual identity.
- A hero that includes a realistic example profile/yearbook preview with **synthetic data clearly marked as demo**.
- Show a concrete item with a title, description, original URL and owner role. Make links easy to discover.
- Avoid marketing filler, vague promises, empty hero graphics, or generic corporate dashboard aesthetic.
- Clear difference between evergreen profile and annual yearbook.
- Primary content exists as reusable UI data/components; do not hardcode text across multiple pages.
- Prepare SEO metadata, correct social preview tags and friendly content when JS is unavailable where feasible.
- Verify contrast, keyboard use, responsive breakpoints, loading/empty/error states.

## Launch positioning, not yet published

LinkedIn opening idea (for a later, user-approved social post):
`What if we're measuring the wrong things when we talk about contributing to a community? Not how many certifications we earned or commits we pushed, but what we actually shared with others.`

Avoid accusing people of being selfish. Challenge achievement-focused metrics rather than blaming the community.
