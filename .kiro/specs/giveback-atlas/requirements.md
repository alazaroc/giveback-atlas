# Giveback Atlas — Requirements

Workflow: Feature Spec, Requirements-First. Sources of truth: `docs/product_brief.md` (scope, data, privacy, MVP) and `docs/home_content.md` (copy, identity, home structure). Where they disagree, the brief wins on scope and the home content wins on wording.

Proposition: **Celebrate what you shared. Inspire others to give back.**

Priority: **P0** = MVP gate, **P1** = ship if time allows, **P2** = post-MVP. Increments: **I1** Foundation, **I2** Catalog, **I3** Importers, **I4** Yearbook, **I5** Quality & Launch.

## 0. Source conflicts and how this spec resolves them

| # | Conflict or gap | Resolution used in this spec |
|---|---|---|
| C1 | File names: the request and `home_content.md` say `product-brief.md` / `home-content.md`; the files on disk are `product_brief.md` / `home_content.md`. | Spec cites the on-disk names. Rename to hyphens only if you want (no code depends on it). |
| C2 | Brief: anonymous users can "preview GitHub imports and create a sample yearbook". Home: "no account for sample/demo exploration". Brief also says publishing/editing needs identity. | One anonymous **Sandbox** (`/try`): state lives in the browser only, never persisted, GitHub preview is read-only and cached. Persisting, editing a stored catalog and publishing need an account. |
| C3 | Brief: `Asset` table with `storage_key`. First draft of this spec said Gen 3 has no storage. **Corrected 2026-12-14 after reading the docs:** Gen 3 has no *managed* file storage (the CLI has no storage commands), but an **Amazon S3 integration** exists: you create the bucket outside Amplify and connect it; app server code gets `BUCKET_NAME`/`BUCKET_REGION`, and access per user is enforced with a `files` table + RLS and presigned URLs ([docs](https://docs.aws.amazon.com/amplify/latest/userguide/integrations-amazon-s3.html)). | MVP renders images **on demand and deterministically** in a route handler, so no bucket, no `Asset` table and no extra service. The S3 integration is the documented upgrade path (cache of rendered PNGs, user covers) and the schema leaves room for a `files` table; it is not P0. |
| C4 | Brief: "API backend imports and merges". Gen 3 backend has no functions of its own; [server-side logic](https://docs.aws.amazon.com/amplify/latest/userguide/backend-server-logic.html) is either **route handlers in the app** (60 s / 6 MB limits) or **separate AWS Lambda functions** deployed with SAM, optionally scheduled with EventBridge Scheduler (extra IaC, IAM, and cost outside the Amplify free plan). | MVP uses route handlers: user-triggered, bounded, resumable via `ImportSource.cursor`. Scheduled sync (Lambda + EventBridge) is P2. The only schedule needed (keep-alive) uses GitHub Actions, which costs nothing on a public repo. |
| C5 | Brief: "claim a profile" and "avoid indexing unclaimed profiles". Nothing in the MVP creates profiles for people who did not sign up. | **No unclaimed profiles exist.** A profile is created only by its owner. The demo profile is system-owned, flagged `is_demo`, `noindex`. "Claim" reduces to slug reservation at sign-up. |
| C6 | Brief: `User.deleted_at` (soft delete) vs "owner may delete profile". | Deletion is a **hard delete** with cascade, including the auth user. No `deleted_at`. |
| C7 | Brief: `visibility`, `editorial_status` and `publication_state` overlap. | Two orthogonal fields on a contribution: `editorial_status` (`draft`\|`approved`) and `visibility` (`visible`\|`hidden`). Public iff approved AND visible AND profile published (R-PRI-1). Yearbook has its own `publication_state`. |
| C8 | Brief: `Yearbook.featured_contribution_ids` (array) and no field for the "favorite contribution" or the social post. | Join table `yearbook_features(position)`, plus `favorite_contribution_id` and `linkedin_draft` on `yearbooks`. |
| C9 | Brief: "show/hide counts" (profile and yearbook); request: "per category". | `count_visibility` is a per-category map, default all hidden (brief: counts optional). Same control on profile and yearbook. |
| C10 | Brief: export "JSON/CSV or Markdown as practical". | P0: JSON (lossless) and Markdown (readable). CSV is P1. |
| C11 | Brief: "profile QR/short URL if desired". | P1. Image footer always prints the profile URL as text; QR is P1. |
| C12 | Brief: deadline "15 Jan 2027 due to contradictory rules". | Official Rules (read 2026-12-14, last updated 2026-12-09): submissions close **15 Jan 2027 11:59 PM PT**; judging 16 Jan–12 Feb; finalist revisions follow; winners announced afterwards. No contradiction found. Plan to submit by **8 Jan**. |
| C13 | Home labels (`Shared tools`, `Community & events`) differ from keys (`shared_apps`, `community_events`). | Keys are stable identifiers; labels live in the content catalog. |
| C14 | Brief: Bedrock "optional" for stories; request: "control any AI invocation". | P0 drafts are **template-based, no model**. Bedrock is P1, behind a flag, off by default (see R-AI). |
| C15 | Brief mentions `giveback_audit_2025_2026.json/.csv` as a prepared seed. It is not in the repo and holds real, unverified data about a real person. | Not used. The demo is fully synthetic (R-DEM). If you want your own profile, you create it through the product after launch. |
| C16 | Brief "verify author and external ownership" for PRs and GitHub items, but importing by username proves nothing about who is typing. | GitHub items become `verified` only after the user links GitHub through sign-in. Otherwise the item is `declared` and labelled so (R-IMP-6). |
| C19 | The brief requires `first_published_at` dates, but the owner's real data (audit CSV) has many contributions known only by month or year ("2026-02", "2026"). | Dates carry their precision (`year`, `month`, `day`): stored as the first day of the period plus `first_published_precision`, shown as "2026", "Feb 2026" or "14 Feb 2026". Never invent a day. |
| C20 | Request asked whether DynamoDB would be cheaper than PostgreSQL. | Keep Amplify's managed PostgreSQL: it is included in the free Basic plan (100 BCU-hours per backend, 1 GB per branch), sleeps after 5 idle minutes, and is the only store that works with Amplify sign-in and RLS. DynamoDB would need a `custom` integration (full role-permissions mode), is billed outside the plan, and moves authorization into app code. |
| C17 | `docs/giveback_audit_2025_2026.csv` (49 rows: 40 verified, 8 candidate, 1 excluded) now exists. It is real, owner-curated data with statuses and notes, but the brief says it is pre-publication research. | Used as a **private acceptance fixture** for importers, dedupe and category rules (e.g. DEV.to/blog crosspost, certification articles flagged as excluded, cancelled talk). **Not committed** to the public repo (git-ignored). After launch, the owner may load it into his own real profile through the product, with his consent. The public demo stays synthetic. |
| C18 | Official Rules add constraints not in the brief: the repository **must be public with an OSI license**; the article must be **published on AWS Builder Center** (not only on your blog) and include category, cost and links; the video must **verbally mention the Competition**, start its description with `#AWSAmplifyCompetition`, be public on YouTube/Vimeo/Facebook/Youku, and contain no third-party trademarks or copyrighted music; the app must be reachable by the **AI scoring system** as well as judges (ship gate, pass/fail); the app must be original and **not previously published**; Spain is not on the excluded-country list. | Added to R-CH and R-QA below. |

Challenge category tag: **#personal-expression** (digital portfolio). `#social-good` needs measurable improvement for underserved groups, which this app does not claim.

Recorded challenge requirements (from the official page and Rules): Amplify skill installed in the AWS Agent Toolkit and used; app deployed on Amplify free tier; public live URL during judging; GitHub repo with README and open-source license; demo video under 3 minutes; article of 500+ words (overview, why it matters, an "aha" moment, a helpful tip or resource, lessons, running cost); one category tag; original, previously unpublished work. Scoring: 25% each for technical innovation, craft and execution, usefulness and impact, creativity and storytelling.

## 1. Product guardrails (apply to every requirement)

- G1. The product never shows or stores a score, ranking, percentile, streak, "impact" figure, star/follower/commit/issue count, or certification.
- G2. Counts describe only approved, visible items, per category, and are off by default.
- G3. Every contribution that is shown publicly has at least one working source URL, except `community_events` and `talks_workshops` which require a corroborating URL as well (no URL-less public entries).
- G4. Nothing is invented: no contribution, number, participation or link comes from a model or from inference. Imported data is a **candidate** until the user approves it.
- G5. All user-facing text comes from a typed content catalog (English now, Spanish-ready); no copy hardcoded across pages.

## 2. Requirements

Each requirement lists acceptance criteria in EARS style and the test that proves it (U = unit, I = integration against the local Amplify stack through the Data API, E = Playwright end-to-end, A = axe accessibility check).

### R-HOME Public home (P0, I1)

Story: as a visitor I understand the purpose, what counts and what does not, and can explore an example without an account.

- R-HOME-1. WHEN a visitor opens `/`, THE SYSTEM SHALL render, in order, the sections defined in `home_content.md` §1–7 and the footer (hero, two experiences, what counts, exclusions, sources not statistics, how it works, closing CTA). [E]
- R-HOME-2. THE hero SHALL include a preview of a synthetic profile card with a title, description, role, and visible original URL, labelled **Demo data**. [E]
- R-HOME-3. THE primary CTA SHALL lead to `/create`; the secondary CTA to `/u/demo`. [E]
- R-HOME-4. THE page SHALL NOT contain rankings, scores, charts of totals, or invented impact numbers. [E: text assertions against a deny-list]
- R-HOME-5. THE page SHALL be readable with JavaScript disabled (server-rendered), expose title, description, canonical, Open Graph and Twitter tags. [E]
- R-HOME-6. THE page SHALL pass keyboard navigation, visible focus, WCAG AA contrast and have no axe violations at 360, 768 and 1280 px. [A]

### R-ONB Onboarding and identity (P0, I1)

- R-ONB-1. WHEN a visitor opens `/create`, THE SYSTEM SHALL offer three starts: GitHub username, blog/DEV.to, or "just a few links" (manual). None requires an account to begin. [E]
- R-ONB-2. THE `/try` Sandbox SHALL let an anonymous visitor add or preview items and build a sample yearbook with state kept only in the browser; closing the tab discards it. A banner SHALL say so. [E]
- R-ONB-3. WHEN the visitor chooses to save or publish, THE SYSTEM SHALL require sign-up/sign-in (email + password; GitHub sign-in is P0 for verification, R-IMP-6) and SHALL offer to carry sandbox items into the account. [E]
- R-ONB-4. WHEN an account is created, THE SYSTEM SHALL create a **private** profile with a unique slug (3–30 chars, `[a-z0-9-]`, not reserved, not starting or ending with `-`). [U, I]
- R-ONB-5. THE SYSTEM SHALL let a new user reach a first approved contribution in under 10 minutes without an import (measured in the pilot, R-QA-8). [E: scripted path under 2 minutes]

### R-CAT Catalog (P0, I2)

- R-CAT-1. THE owner SHALL create, edit, hide, unhide, approve and delete contributions with category, personal role, title, description (≤ 600 chars), dates, and one or more URLs with kinds (`app|repo|article|event|recording|slides|other`). [E, U]
- R-CAT-2. THE taxonomy SHALL be exactly the six categories in the brief. There SHALL be no mentoring category, no certifications, courses, employment items, or challenge participation as such. [U: schema check constraint; E: category list]
- R-CAT-3. Category rules SHALL be validated: `open_source_projects` and `open_source_collaborations` need a `repo` or PR URL; `shared_apps` needs a public `app` URL and SHALL NOT store or display a private repository URL; `talks_workshops` and `community_events` need an `event` or `recording` URL; `articles_resources` needs an `article`, `recording` or `slides` URL. [U]
- R-CAT-4. Each contribution SHALL carry provenance: `discovered` (importer), `url_sourced` (user pasted a URL and the server read its public metadata), or `declared` (typed by the user). The UI SHALL show it. [E]
- R-CAT-5. Dates SHALL distinguish `first_published_at`, `last_updated_at` and `created_at` (import time); a re-import SHALL never create a new contribution or change `first_published_at` of an existing one. [U]
- R-CAT-6. WHEN two contributions look like the same work, THE SYSTEM SHALL propose a merge and SHALL NOT merge without the owner's confirmation; a merge keeps all URLs, one marked `canonical`. [U, E]
- R-CAT-7. THE dashboard list SHALL support search, filter by year, category, status and provenance, and SHALL have loading, empty and error states. [E]

### R-PUB Public profile (P0, I2)

- R-PUB-1. `/u/[slug]` SHALL render all **approved, visible** contributions of a **published** profile, grouped by year then category, with title, description, role, date and visible source links. [E, I]
- R-PUB-2. THE page SHALL be searchable and filterable by year and category, and the active filters SHALL be in the URL (`?year=2026&category=articles_resources&q=...`) so any view is linkable. Each contribution SHALL have an anchor (`#c-<id>`). [E]
- R-PUB-3. Every external link SHALL open with `rel="noopener noreferrer nofollow ugc"`, only `https:` and `http:` URLs are rendered as links. [U]
- R-PUB-4. WHEN the profile owner enabled counts for a category, THE page SHALL show it as a plain number beside the category heading, never as a chart, ranking, comparison or percentage. [E]
- R-PUB-5. THE profile page SHALL set per-profile title, description and OG image; an unpublished or missing profile SHALL return 404 with no information leak, and drafts SHALL be `noindex`. [E, I]
- R-PUB-6. THE profile MAY show badge affiliations (e.g. AWS Community Builder, Kiro Ambassador) in the bio area as plain text chips, never as contributions and never counted. [U, E]

### R-PRI Privacy, ownership, publication (P0, I1–I2, hardened I5)

- R-PRI-1. A contribution is visible to anonymous users **only if** `editorial_status = approved` AND `visibility = visible` AND the owner's profile `is_published`. This SHALL be enforced by database policies, not only by the UI. [I: owner A, user B, anon matrix on every table]
- R-PRI-2. A user SHALL read and write only their own rows in every table. Cross-user insert, update, delete and read SHALL fail. [I]
- R-PRI-3. A profile SHALL be unpublished by default. WHEN the owner publishes, THE SYSTEM SHALL show what becomes public, require an explicit consent checkbox, and store `consent_at`. [E, I]
- R-PRI-4. THE owner SHALL unpublish in one click; public pages and image routes SHALL stop serving that content immediately (cache revalidated). [E]
- R-PRI-5. THE owner SHALL delete the profile: all rows and the auth user are removed after a typed confirmation. [E, I]
- R-PRI-6. THE owner SHALL export their data as JSON (all tables for that owner) and Markdown (public catalog). [U, E]
- R-PRI-7. Private GitHub data SHALL never be requested, fetched or inferred. Only unauthenticated public endpoints and a read-only server token for **public** data are used; no repository the user did not publish is listed. [U, review]
- R-PRI-8. No real person's profile SHALL be published without that person's own consent action (R-PRI-3); demo data is synthetic and flagged. [I]
- R-PRI-9. THE privacy page SHALL state what is stored, what is public, retention and deletion, and the third parties contacted (GitHub, DEV.to, user-supplied feeds). [E]

### R-IMP Importers (P0, I3)

- R-IMP-1. **GitHub public:** given a username, THE SYSTEM SHALL list (a) the user's own public, non-fork, non-archived-optional repositories, and (b) merged pull requests authored by that user to repositories owned by someone else. It SHALL exclude own-repo PRs, commits, issues, stars, private or forked-only content. [U with recorded fixtures, I]
- R-IMP-2. **DEV.to:** given a username, THE SYSTEM SHALL fetch published articles (canonical URL, title, description, `published_at`, `edited_at`, cover) via the public API. [U with fixtures]
- R-IMP-3. **RSS/Atom:** given a feed or blog URL, THE SYSTEM SHALL discover the feed (`<link rel="alternate">`), parse RSS 2.0 and Atom, and keep canonical URL, title, summary text, dates. [U with fixtures]
- R-IMP-4. All fetched data SHALL arrive as `ImportCandidate` rows with `review_state = pending`; nothing becomes a contribution until the user accepts it. Reject is remembered so the item is not proposed again. [U, E]
- R-IMP-5. THE review screen SHALL show, per candidate: title, description, source link, suggested category, possible duplicates; actions: accept, edit-then-accept, reject, merge into existing. Bulk accept SHALL still require a visible confirmation of the count. [E]
- R-IMP-6. WHEN the user has linked a GitHub identity matching the imported login, candidates SHALL be marked `verified`; otherwise they are labelled `unverified` and accepted items get provenance `declared`-level trust in the UI (never presented as verified). [U, E]
- R-IMP-7. **Safe fetching.** Every outbound request SHALL: allow only `https` on port 443; resolve DNS and reject loopback, private, link-local (incl. `169.254.169.254`), CGNAT, multicast, IPv6 equivalents and IPv4-mapped IPv6; connect to the validated IP (no rebind); follow at most 3 redirects, re-validating each hop; time out at 8 s; cap the body at 2 MB while streaming; accept only expected content types; use a fixed User-Agent. [U: table-driven tests for each blocked range, redirect-to-private, DNS rebind, oversize, slow body]
- R-IMP-8. Imported text SHALL be treated as hostile: HTML stripped to text, length-capped, control characters removed, XML parsed with entity expansion disabled, output escaped on render. [U]
- R-IMP-9. THE importer SHALL handle: not found, empty result, network error, rate limit (GitHub 403/429 with reset time), invalid feed, and partial results; each SHALL set `ImportSource.status/error` with a plain-language message and a safe **Retry**. Repeating an import SHALL be idempotent. [U, E]
- R-IMP-10. THE system SHALL cache public metadata by normalized key for 15 minutes in the database so repeated or anonymous previews cannot exceed upstream rate limits; anonymous preview SHALL be capped (30 results, 1 source per request). [U, I]
- R-IMP-11. Generic web page AI extraction is **out of scope** for the MVP (P2). URL-sourced entries read only standard metadata (`og:`, `<title>`, JSON-LD `Article`/`Event`) through the safe fetcher. [U]
- R-IMP-12. Dedupe SHALL use canonical URL, external id and content key, never the title alone; a title/date similarity may only **suggest** a merge. [U: fixtures with crossposts, utm params, `www`, trailing slash, AMP, DEV.to `canonical_url`]

### R-YB Yearbook (P0, I4)

- R-YB-1. FOR each year the owner MAY create one yearbook: choose featured contributions from approved ones (max 12, ordered), pick one favorite, write a narrative (≤ 1,200 chars) and thank-yous (≤ 600 chars). The full catalog SHALL NOT be reduced to the featured items. [E, I]
- R-YB-2. THE owner SHALL toggle count visibility per category; counts are computed from approved, visible contributions with `first_published_at` in that year and SHALL be hidden by default. [U, E]
- R-YB-3. `/u/[slug]/[year]` SHALL render the published yearbook with featured items and their source links; unpublished yearbooks return 404 and are `noindex`. [E, I]
- R-YB-4. THE system SHALL export deterministic PNGs at 1200×627, 1080×1080 and 1080×1350. Same inputs SHALL give byte-identical output; text SHALL fit without clipping (truncate with an ellipsis, never overflow); the profile URL SHALL be printed legibly. [U: golden-image hash; E: download]
- R-YB-5. THE image SHALL show only: display name, year, favorite and featured titles, optional per-category counts that the owner enabled, profile URL. It SHALL NOT show scores or comparisons. [U]
- R-YB-6. THE system SHALL produce an editable LinkedIn draft from a template using only approved data (featured titles, their URLs, enabled counts, thank-yous). It SHALL be copyable, never auto-posted, and SHALL show a "review before posting" note. [U, E]
- R-YB-7. THE system SHALL render the draft in English, and the template strings SHALL live in the content catalog. [U]
- R-YB-8. Comparison of 2025 vs 2026 is **P2**; no code path or table SHALL depend on it.

### R-AI Optional AI assistance (P1, I4 if time)

- R-AI-1. Default OFF. A feature flag AND a per-user opt-in SHALL gate every model call. [U]
- R-AI-2. THE model SHALL receive only fields the owner approved (titles, descriptions, categories, URLs) and SHALL be asked to draft a narrative or classify a category. [U]
- R-AI-3. Output SHALL be post-validated: every URL and every number in the output must exist in the input; otherwise it is discarded and the template draft is used. [U]
- R-AI-4. Limits: one model, `maxTokens` ≤ 600, ≤ 5 calls per user per day and ≤ 200 per day globally, enforced in the database; the demo and sandbox SHALL never call a model. [U, I]

### R-DEM Demo (P0, I1; extended each increment)

- R-DEM-1. `/u/demo` SHALL show a fully synthetic profile with all six categories, multiple years, a crossposted article with alternative URLs, and a yearbook `/u/demo/2026`, each entry linking to a stable, safe destination (the project's own docs or `example.com`-style placeholder pages under the app's domain). [E]
- R-DEM-2. Demo content SHALL be loaded by a repeatable seed (`seed.sql`) for local and preview environments, and be marked `is_demo` and visibly labelled "Demo data" on every page that shows it. [I, E]
- R-DEM-3. A judge SHALL be able to do the core flow **without any account**: open `/try`, paste a GitHub username (cached public data), review candidates, approve, build a yearbook and download an image. [E: the demo script]
- R-DEM-4. Sign-up with email SHALL also work for judges without extra steps (email verification policy decided in the I1 spike, see design risk R7).

### R-QA Quality, security, launch (P0, I5; checks start in I1)

- R-QA-1. Authorization matrix test for every table and route (owner / other user / anon / demo). [I]
- R-QA-2. `local db lint --level error` (RLS) SHALL pass in CI; every table has grants, RLS and policies in its migration. [CI]
- R-QA-3. Security headers (CSP allowing only the backend URL in `connect-src`, HSTS, `frame-ancestors 'none'`, `X-Content-Type-Options`, strict referrer policy). [E]
- R-QA-4. No secrets in the repo or client bundle; only the publishable key is public. [CI: secret scan + bundle grep]
- R-QA-5. Link checker over demo data and docs; broken external links in a user's own catalog are flagged to the owner, never silently dropped. [E]
- R-QA-6. Accessibility (axe, keyboard paths) and responsive checks on home, create, dashboard, profile, yearbook at 360/768/1280. [A, E]
- R-QA-7. Cost guardrails: usage/limit script (`app get` BCU-hours, storage), EventBridge call every 3 days against the 7-day free-plan pause, written budget in README. [script]
- R-QA-8. Pilot with 5–10 community members; success measures from the brief (first profile < 10 min, every highlighted item has a working URL, no duplicate counts, some outputs shared). [manual]
- R-QA-9. Unit tests for dedupe, canonicalization, validators, safe fetcher, state rules, counts and templates; integration tests for RLS; e2e for the five core flows. Coverage targets: 90% lines on `lib/` pure modules, none enforced on UI.

### R-CH Challenge delivery (P0, I5)

- R-CH-0. THE public pages SHALL be fully readable by an automated scorer: no login wall for the demo, server-rendered content, no CAPTCHA, no bot-blocking rules of our own, and `robots.txt` that allows `/`, `/u/demo` and `/try`. Verify with `curl` and with the managed firewall logs after deploy. [E, manual]

- R-CH-1. **Public** GitHub repo `alazaroc/giveback-atlas` with an OSI license (MIT; required by the Rules), README (what, why, run locally, architecture, cost), `amplify.jsonc` and `migrations/` committed, `.secrets/` and `amplify.local.json` ignored.
- R-CH-2. Evidence of the Amplify skill: `docs/challenge/skill-evidence.md` with the install command, `aws agent-toolkit` output, skill version (`aws-amplify` v3 found at `~/.kiro/skills/aws-amplify`), and a dated log of the skill-driven commands (`create`, `local init`, `local run`, `migration create/apply`, `deploy`), plus screenshots.
- R-CH-3. Deployment on Amplify Basic (free), region **eu-west-1** (eu-south-2 is not supported by Amplify Gen 3), reachable at a public URL through judging (16 Jan–12 Feb, plus the finalist-revision week if reached). `production` is the URL submitted, and a `docs/challenge/runbook.md` to resume a paused backend.
- R-CH-4. Demo video under 3 minutes following the problem → product → "aha" arc; says aloud that it was made for the AWS Amplify Your Ideas Competition; description starts with `#AWSAmplifyCompetition`; public on YouTube; no third-party trademarks or copyrighted music (use own screen captures and royalty-free or no music).
- R-CH-5. Article of 500+ words **published on AWS Builder Center** with: overview and why it matters, key insight, tip or resource for the community, lessons and what to do differently, real running cost from `app get`, category, and links to live app, repo and video.
- R-CH-6. One category tag (#personal-expression) set in Builder Center.

## 3. Out of scope for the MVP

2025 vs 2026 comparison; Sessionize/Builder Center importers; GitHub App or authenticated private contribution aggregates; direct LinkedIn publishing; CSV export (P1); QR/short URLs (P1); Bedrock (P1); Spanish UI (structure only); scheduled sync; admin dashboards beyond three aggregate counters (import completion, opt-ins, link clicks are P1, no per-person scoring).

## 4. Traceability to the request

| Request item | Requirements |
|---|---|
| Attractive public home | R-HOME |
| Onboarding with/without GitHub | R-ONB, R-IMP-1, R-IMP-6 |
| Auth to edit/publish | R-ONB-3, R-PRI |
| Complete catalog with filters and accessible URLs | R-CAT, R-PUB |
| CRUD and visibility | R-CAT-1, R-PRI-1 |
| GitHub / DEV.to / RSS imports, review, dedupe | R-IMP |
| OSS own vs collaborations vs private-code apps | R-CAT-2, R-CAT-3, R-IMP-1 |
| Yearbook, featured items, per-category figures | R-YB-1, R-YB-2 |
| Images and LinkedIn text | R-YB-4–7 |
| Publish, unpublish, export, delete | R-PRI-3–6 |
| Challenge requirements and demo for judges | R-CH, R-DEM |

## 5. V1 product review (added 2026-12-15, branch `feature/v1-growth`)

Goal: more people reach value, keep it, share it and discover others, without changing the identity (six categories, no rankings, scores, commit counts or certifications), the Amplify architecture or the auth model.

Phase 0 audit findings: preview and production were deployed from the working tree with the CLI while `origin/main` was still at `506848d`, so `/discover` was live but missing from the `main` reviewed externally. Fix: push `main`/`develop` and deploy only from CI. Browser audit of preview (desktop and Pixel 7, 11 routes): no console errors, no broken internal links, no horizontal overflow. Real defect found in code: the old trial bridge cleared the trial even when some saves failed, and saves deleted links before inserting new ones (not atomic).

### V1-P0 (must ship)

- **V1-CONV-1 Value first.** The trial starts without any gate (no name form). AC: `/try` opens the catalog directly; the name can be added in Profile & privacy; the image shows "Your name" until then.
- **V1-CONV-2 Contextual invitation.** Once the trial has an approved, visible contribution, the workspace shows exactly: "Your Giveback Profile is taking shape. Create your free account to save it, keep adding contributions and publish your own link." with a "Create my free account" button. Before that, only a quiet note. AC: e2e `trial to account`.
- **V1-CONV-3 Continue where you left off.** Sign-up and sign-in from the trial (email or Google) land on `/dashboard?from=try`; the trial page the visitor was on is remembered and offered after saving (`/try/yearbook` → `/dashboard/yearbook`). AC: e2e.
- **V1-MIG-1 Safe migration.** The trial moves into the account with all links, profile details, pending candidates and yearbooks (headline, narrative, thanks, favorite, highlights, numbers), with ids remapped. AC: unit `migrateSandbox`.
- **V1-MIG-2 Recoverable and idempotent.** Progress is saved after every step; contributions are matched by canonical key; a retry never duplicates; an account yearbook edited after sign-up is never overwritten. The trial is cleared only when everything was saved; failures are listed with a "Try again" button and "Discard trial". AC: unit tests for partial failure, retry, lost progress and edited yearbook.
- **V1-MIG-3 Atomic saves.** A contribution with its links and a yearbook with its highlights are saved in one transaction (`save_contribution`, `save_yearbook`, `SECURITY INVOKER`, execute for `authenticated` only). AC: RLS test shows a bad link leaves the old row intact, another user's id fails, a yearbook can't feature someone else's item, anon can't call them.
- **V1-ENV-1 Environments.** Google redirect URIs are per backend (`<backend>/auth/callback/google`), so preview and production never share sessions or data. Google is on in preview; production needs the owner's yes.

### V1-P1 (ship before the freeze)

- **V1-SHARE-1** Profile and yearbook pages offer native share (where available), copy link and LinkedIn share, plus a discreet "Create your own" and a Discover link. AC: e2e checks the buttons and the LinkedIn URL.
- **V1-SHARE-2** Social images use `?rev=<hash of what the image shows>`, so a shared link shows the current image after any visible change (title, highlights, name, numbers) and keeps the cache otherwise. AC: unit `cardVersion`.
- **V1-DISC-1 Separate opt-ins.** Publishing makes a profile reachable by link only. "Show me in Discover" and "Allow search engines" are separate from publishing, owner-only, off in the database. The publish step offers both pre-selected, next to the consent checkbox that stays unticked. AC: RLS test; e2e unticks both, publishes, and shows the profile is absent from Discover until the owner turns it on.
- **V1-DISC-2 Search.** Discover searches people (name, bio) and contributions (title, description) by words in any order, filters by category, links to the original resources, orders by recency (never popularity). AC: unit `searchDiscover`.
- **V1-DISC-3 Low-user states.** Empty directory shows the map, an explanation and the example profile; fewer than six people adds a note and the example card; no results offer a way back. Demo data is always labelled.
- **V1-SEO-1** Profiles and yearbooks are `noindex, follow` unless the owner allowed indexing, it isn't the demo and the environment is production. `sitemap.xml` lists only opted-in profiles; preview `robots.txt` disallows everything and its sitemap is empty. AC: unit `profileRobots`, `environmentOf`.
- **V1-ANA-1 Privacy-light funnel.** Ten steps (see `docs/analytics.md`) with a random browser id, no PII or content, Do Not Track / GPC respected, service-role insert, no user grants. AC: RLS test; local run records each step.
- **V1-UX-1 Direct start.** `/create` has one-field forms for GitHub and blog that open the trial import already running. AC: e2e on desktop and mobile.

### V1-P2 (after the freeze, if useful)

- **V1-UX-2** Story prompts under an empty narrative, built from the owner's own items, never generated text or numbers (done). A model-based helper stays out: cost outside the plan and it would write for the owner.
- **V1-UX-3** Topic tags on contributions (schema change) if search by words proves insufficient in the pilot.
- **V1-ANA-2** A weekly funnel snapshot in `docs/challenge/cost-log.md` for the article.
