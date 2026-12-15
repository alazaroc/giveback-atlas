# Giveback Yearbook — Design

> Implemented. The current, code-verified description is in `docs/architecture/overview.md`; this file keeps the original reasoning and risks.

Read with `requirements.md`. Facts about Amplify Gen 3 below come from the installed `aws-amplify` skill (v3, `~/.kiro/skills/aws-amplify`) and the current [Amplify docs](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.html), checked on 2026-12-14. The repo already holds `amplify.jsonc` (`production`, `preview`, empty `backend`), `migrations/` and `.secrets/` from `local init`, so it is **Gen 3** (no `amplify/backend.ts`, no `ampx`, no Gen 2 constructs).

## 1. Architecture at a glance

```
Browser ──HTTPS──> Amplify Gen 3 hosting (managed WAF)
                    │  Next.js 16 (App Router, TypeScript) via @aws-amplifygen3/adapter-nextjs
                    │   ├─ Server Components / route handlers: public pages, OG + image export,
                    │   │   importers (safe fetcher), export, delete-account
                    │   └─ Client Components: forms, review queue, yearbook editor
                    │
                    └──> Amplify Gen 3 backend (one endpoint)
                          ├─ /auth  email+password, GitHub social (identity proof only)
                          ├─ /rest  Data API over PostgreSQL 17 (RLS on every table)
                          └─ PostgreSQL: profiles, contributions, urls, imports, yearbooks, caches
External (server only): GitHub REST (public, read-only token), DEV.to API, user-supplied RSS/Atom
Optional (P1, flag off): Amazon Bedrock via the Amplify `bedrock` integration
```

Region: **eu-west-1** (profile `webs`, account 000345487168). `eu-south-2` and `eu-central-1` are refused by the CLI ("Amplify is not available in the eu-south-2 Region"); eu-west-1 was verified with `aws amplifygen3 app list`. Reported availability is nine regions.

Not used in the MVP: Lambda, DynamoDB, S3, Cognito, SES, EventBridge, API Gateway, Gen 2 `defineAuth/defineData`. Considered and deferred (documented Gen 3 options): the **S3 integration** (existing bucket + `files` table with RLS + presigned URLs) for cached images or uploads, and **Lambda + EventBridge Scheduler** (SAM) for scheduled sync. Everything is the Gen 3 backend plus Next.js server code. This keeps the deployment to one `amplify.jsonc`, one `migrations/` folder, and the free plan.

## 2. Architecture decisions (ADRs)

| ID | Decision | Why | Alternatives rejected |
|---|---|---|---|
| A1 | **Gen 3 only**, Next.js ≥ 16.2 + TypeScript, `deploy.build = npx @aws-amplifygen3/adapter-nextjs`, Node ≥ 24 (the docs' prerequisite; Node 24.24 installed with nvm, `.nvmrc` pins 24). | Skill says the adapter builds 15.5.15+ and 16.0+; 16.2+ avoids the Node-runtime middleware limitation. SSR is needed for SEO, OG tags and noindex control. | Vite SPA (no SSR/OG), Gen 2 (older generation, explicitly excluded). |
| A2 | **Authorization lives in Postgres RLS**; server code acts **as the user** (their JWT via `createServerAuth`) wherever possible. `service_role` (`createServerAdmin`/`awsCredentialsProvider`) only in three server-only modules: account deletion, demo seeding/cache writes, GitHub-link verification. | R-PRI-1/2 require backend enforcement. Least privilege. | Checking ownership in route handlers only. |
| A3 | Public read policies reference publication state through an `exists(...)` on `profiles` (anon may read only published profile columns). | One rule, testable through the Data API; avoids `SECURITY DEFINER`. Fallback if performance or recursion appears: a `private.is_published(owner)` definer function in a `private` schema (documented skill pattern). | Duplicating `is_published` on each row (drift risk). |
| A4 | **Column-level grants** for `anon` on `profiles` (slug, display_name, bio, badges, locale, is_published, is_demo, published_at). `consent_at`, `verified_github_login`, preferences and auth identity stay owner-only. | The skill warns a readable row exposes every granted column. | Separate public-view table to sync. |
| A5 | **Deterministic images with `next/og` (Satori + resvg) in a route handler**, no stored files. Bundled fonts, fixed layout, no timestamps. | Gen 3 has no managed storage (only the S3 integration with a bucket we would create and own); on-demand render is cheaper, needs no extra service and stays deterministic; deterministic, cheap, same engine for OG previews. Spike in I1 proves it runs on the Amplify adapter. Fallback: render the same React component client-side with `html-to-image` for the three sizes. | Headless Chromium (too heavy), S3 bucket + integration (extra service, cost). |
| A6 | **Importers = user-triggered route handlers**, bounded by 60 s, paginated with a persisted cursor, results written as `ImportCandidate`. No scheduler. | Backend has no functions of its own; route handlers deploy with the app and run as the user. | Lambda + EventBridge Scheduler (documented, but extra IaC/IAM/cost; P2). |
| A7 | **Anonymous Sandbox is client-side only** (IndexedDB/localStorage + stateless server calls for preview and images). | Satisfies C2 without anonymous DB writes or abuse surface. | Anonymous Postgres sessions. |
| A8 | **GitHub identity proof via GitHub social sign-in** (`socialProviders.github`, scope: public profile only). The server compares the OAuth login to the importing username and stores `verified_github_login`. | The only way to know the person importing `octocat` is `octocat` (C16). Needs one GitHub OAuth App and a backend secret. | Gists-challenge or bio-token verification (more friction; P2). |
| A9 | **Hard delete**, cascade from `profiles`, then `createServerAdmin().deleteUser`. | C6, privacy by design. | Soft delete. |
| A10 | **Template-based drafts first**, Bedrock later and optional. | Cost, accuracy (G4), no model approval needed for judges. | AI-first drafts. |
| A11 | **Content catalog**: `content/en.ts` typed by `content/schema.ts`; components take keys, never literals. Locale param is plumbed (`en` only). | G5, "Spanish-ready". | `next-intl` now (routing complexity before there is a second language). |
| A12 | **Two environments**: `preview` (default, used for integration and judging) and `production` (only with your explicit yes). Judges' URL = whichever is stable; decision at I5. | Skill rule: schema reaches production only after a checked preview; production deploys wait for your yes. | Deploying straight to production. |
| A14 | **Managed PostgreSQL, not DynamoDB** (see requirements C20). | Free on Basic, RLS + sign-in integrated, relational data. | DynamoDB via `custom` integration. |
| A15 | **Static demo and static marketing pages.** | Survives a paused backend; saves the 5 vCPU-hour compute allowance. | Seeded demo user per environment. |
| A13 | **Tailwind CSS + a small hand-written component set**, `next/font` self-hosted (no remote fonts, simpler CSP). | Fast, accessible, no UI-kit look. | Component kit defaults (generic dashboard feel). |

## 3. Data model

Types are Postgres. IDs: `uuid default gen_random_uuid()` for rows; `text` for owner ids because `auth.uid()` returns `text`. Owner columns: `owner_id text not null default auth.uid() references auth."user"(id) on delete cascade` (skill rule 10), indexed. All tables in `public`.

```sql
-- 0001_profiles.sql
create type category as enum ('open_source_projects','open_source_collaborations','shared_apps',
                              'articles_resources','talks_workshops','community_events');

create table profiles (
  owner_id text primary key default auth.uid() references auth."user"(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$'),
  display_name text not null check (char_length(display_name) between 1 and 80),
  bio text check (char_length(bio) <= 400),
  badges text[] not null default '{}' check (cardinality(badges) <= 6),   -- plain labels, never scored
  locale text not null default 'en',
  is_published boolean not null default false,
  published_at timestamptz,
  consent_at timestamptz,                         -- set when publishing, required if is_published
  count_visibility jsonb not null default '{}',   -- {"articles_resources": true}, default all hidden
  verified_github_login text,                     -- written only by server (service_role)
  is_demo boolean not null default false,         -- written only by seed (service_role)
  created_at timestamptz not null default now(),
  check (not is_published or consent_at is not null)
);

-- 0002_contributions.sql
create table contributions (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  category category not null,
  role text not null check (role in ('creator','maintainer','contributor','speaker','organizer','host','volunteer','author')),
  title text not null check (char_length(title) between 3 and 160),
  description text check (char_length(description) <= 600),
  first_published_at date,
  last_updated_at date,
  editorial_status text not null default 'draft' check (editorial_status in ('draft','approved')),
  visibility text not null default 'visible' check (visibility in ('visible','hidden')),
  provenance text not null check (provenance in ('discovered','url_sourced','declared')),
  verified boolean not null default false,        -- true only via server check (A8)
  source_platform text,                           -- github|devto|rss|web|manual
  canonical_key text not null,                    -- see §6
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, canonical_key)
);
create table contribution_urls (
  id uuid primary key default gen_random_uuid(),
  contribution_id uuid not null references contributions(id) on delete cascade,
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  url text not null check (url ~ '^https?://' and char_length(url) <= 2000),
  kind text not null check (kind in ('app','repo','article','event','recording','slides','other')),
  is_canonical boolean not null default false,
  verified_at timestamptz,
  unique (contribution_id, url)
);

-- 0003_imports.sql
create table import_sources (
  id uuid primary key default gen_random_uuid(), owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  type text not null check (type in ('github','devto','rss')), username_or_url text not null,
  status text not null default 'idle' check (status in ('idle','running','ok','empty','error','rate_limited')),
  error text, cursor jsonb, last_checked_at timestamptz, unique (owner_id, type, username_or_url));
create table import_candidates (
  id uuid primary key default gen_random_uuid(), owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  import_source_id uuid not null references import_sources(id) on delete cascade,
  external_id text not null, canonical_key text not null,
  parsed jsonb not null,                           -- title, description, urls[], dates, suggested category
  suggested_contribution_id uuid references contributions(id) on delete set null,
  review_state text not null default 'pending' check (review_state in ('pending','accepted','rejected','merged')),
  imported_at timestamptz not null default now(), unique (owner_id, canonical_key));

-- 0004_yearbooks.sql
create table yearbooks (
  id uuid primary key default gen_random_uuid(), owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  year int not null check (year between 2000 and 2100),
  narrative text check (char_length(narrative) <= 1200), acknowledgments text check (char_length(acknowledgments) <= 600),
  favorite_contribution_id uuid references contributions(id) on delete set null,
  count_visibility jsonb not null default '{}', linkedin_draft text check (char_length(linkedin_draft) <= 3000),
  publication_state text not null default 'draft' check (publication_state in ('draft','published')),
  revision int not null default 1, created_at timestamptz not null default now(), unique (owner_id, year));
create table yearbook_features (
  yearbook_id uuid references yearbooks(id) on delete cascade, contribution_id uuid references contributions(id) on delete cascade,
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  position int not null check (position between 1 and 12), primary key (yearbook_id, contribution_id));

-- 0005_server_only.sql  (no grants to anon/authenticated; server uses service_role)
create table public_fetch_cache (key text primary key, payload jsonb not null, fetched_at timestamptz not null default now());
create table ai_usage (owner_id text, day date, calls int default 0, primary key (owner_id, day));   -- P1
```

Notes:
- `updated_at` is set by the app (a migration cannot add a trigger on `auth."user"`, but triggers on our own tables are allowed; use one `touch_updated_at` trigger).
- A trigger/constraint ensures `yearbook_features.contribution_id` belongs to the same owner (policy `with check` with `exists` on contributions where owner = auth.uid()).
- `category`-specific URL rules (R-CAT-3) are validated in `lib/validation` (unit-tested) and mirrored by a DB trigger only if time allows; the RLS is what protects **who**, validation protects **what**.
- Deleting a contribution that is a yearbook favorite sets the favorite to null (`on delete set null`).

### RLS matrix (every table: `enable row level security`, grants and policies in its own migration)

| Table | anon | authenticated (owner) | Server-only |
|---|---|---|---|
| `profiles` | select granted columns where `is_published` | select/insert/update own row (no `verified_github_login`, `is_demo`, `consent_at` unless via server); delete own | `verified_github_login`, demo seed |
| `contributions` | select where approved ∧ visible ∧ owner published | full CRUD on own rows | — |
| `contribution_urls` | select where parent contribution is public | CRUD on own rows | — |
| `import_sources`, `import_candidates` | none | CRUD on own rows | — |
| `yearbooks` | select where `publication_state='published'` ∧ owner published | CRUD on own | — |
| `yearbook_features` | select where parent yearbook published ∧ contribution public | CRUD on own | — |
| `public_fetch_cache`, `ai_usage` | none | none | service_role only |

Every policy is `to <role>`, wraps `(select auth.uid())`, UPDATE has `using` + `with check`. The integration test matrix (R-QA-1) is generated from this table.

## 4. Routes and rendering

| Route | Auth | Rendering | Notes |
|---|---|---|---|
| `/` | public | static/SSR | content from catalog; hero demo card is real demo data |
| `/create` | public | SSR | three starts; leads to `/try` or sign-up |
| `/try` | public | client + stateless API | sandbox, banner "stored only in this browser" |
| `/sign-in`, `/sign-up` | public | server actions that set the session cookie (skill `backend-sdk-server`) | cookie name differs locally and deployed: take it from the response |
| `/dashboard` | owner | SSR | overview, publish checklist |
| `/dashboard/contributions[/new|/[id]]` | owner | SSR + client forms | R-CAT |
| `/dashboard/imports` | owner | SSR + client | sources, review queue, duplicate resolver |
| `/dashboard/yearbook/[year]` | owner | SSR + client | selection, narrative, counts, images, LinkedIn draft |
| `/dashboard/settings` | owner | SSR | slug, bio, badges, publish/unpublish, export, delete |
| `/u/[slug]` | public if published | SSR, `revalidateTag('profile:<slug>')` | filters in the query string |
| `/u/[slug]/[year]` | public if published | SSR | yearbook |
| `/u/[slug]/opengraph-image`, `/u/[slug]/[year]/opengraph-image` | same | route handler | 1200×630 |
| `/api/yearbook/[year]/image?format=…` | owner or public if published | route handler (`next/og`) | `?format=li|square|portrait` |
| `/api/import/[type]` | owner | route handler | POST start/resume, bounded by 60 s |
| `/api/preview/github` | public, capped | route handler | anonymous sandbox preview, cached |
| `/api/export` , `/api/account` (DELETE) | owner | route handler | JSON/Markdown; hard delete |
| `/api/health` | public | route handler | selects 1 from DB, used by keep-alive |
| `/privacy`, `/about`, `/what-counts` | public | static | footer links from `home_content.md` |
| `sitemap.xml`, `robots.txt` | public | generated | only published, non-demo profiles |

Cache policy: public profile pages are tagged; publish, unpublish, edit and delete call `revalidateTag` (skill: `aws amplifygen3 cache revalidate --tag` exists for manual use). Unpublish must also invalidate image routes (R-PRI-4).

## 5. Modules (repo layout)

```
app/                      routes above
components/               Card, ContributionCard, FilterBar, EmptyState, ReviewQueue, YearbookEditor…
content/                  en.ts, schema.ts (home, what counts, exclusions, privacy, templates)
lib/
  backend/                client.ts (browser), server.ts (createServerAuth), admin.ts (service_role, 3 callers)
  domain/                 categories.ts, validate.ts, counts.ts, publication.ts   (pure, unit tested)
  dedupe/                 canonicalUrl.ts, canonicalKey.ts, similarity.ts, merge.ts (pure)
  import/                 github.ts, devto.ts, rss.ts, normalize.ts, pipeline.ts
  net/                    safeFetch.ts, ipRanges.ts, sanitize.ts, xml.ts
  yearbook/               layout.ts, image.tsx, linkedin.ts, templates.ts
  ai/                     (P1) bedrock.ts, guard.ts
migrations/               0001…0005 (+ seed in seed.sql)
tests/ unit/ integration/ e2e/
docs/ challenge/ architecture/ ...
```

Rules: pure modules have no I/O; network access only through `lib/net/safeFetch.ts`; no module outside `lib/backend/admin.ts` imports the admin client.

## 6. Key algorithms

**Canonical URL**: lower-case scheme+host, strip `www.`, default ports, fragments, tracking params (`utm_*`, `ref`, `fbclid`, `gclid`), trailing slash, `/amp` suffix; sort remaining params. GitHub: `github:repo:owner/name`, `github:pr:owner/name#N`. DEV.to: use `canonical_url` when it points elsewhere, so a DEV.to crosspost and the original blog post map to the same key. RSS: `link` (or `guid` permalink).
**Canonical key** = `<platform>:<normalized value>`; stored per contribution and per candidate. Re-import compares keys, so it updates metadata of candidates only, never creates contributions or touches `first_published_at` (R-CAT-5).
**Duplicate suggestion** (never auto-merge): any URL of the candidate equals any URL of an existing item, or normalized-title similarity ≥ 0.85 (token Jaccard + trigram) and dates within 45 days. Output includes the reason string shown to the user.
**Counts**: `count(*) filter (editorial_status='approved' and visibility='visible' and extract(year from first_published_at)=:year)` per category; hidden unless `count_visibility[category]` is true.
**LinkedIn draft** is template + data: opening line from catalog, up to 5 featured titles each with its URL, optional counts line, thank-yous, closing line, hashtags only from user input. Never claims anything not in data. (Template wording is reviewed against the home content tone: challenge metrics, do not accuse.)

## 7. Safe fetcher (R-IMP-7, R-IMP-8)

`safeFetch(url, opts)`:
1. Parse with `URL`; require `https:`, port 443 or empty, no credentials in the URL, host length ≤ 253, not an IP literal.
2. Resolve A and AAAA with `dns.promises.lookup({all:true})`; reject if **any** address is in a blocked range (loopback, RFC1918, 100.64/10, 169.254/16 incl. metadata, 0/8, multicast, reserved, `::1`, `fc00::/7`, `fe80::/10`, IPv4-mapped `::ffff:` of those).
3. Connect to the validated IP with an `undici` `Agent({ connect: { lookup } })` that returns only the pre-validated address (prevents DNS rebinding), setting SNI/Host to the original name.
4. `redirect: 'manual'`, max 3 hops, each hop restarts at step 1.
5. `AbortSignal.timeout(8000)`; read the body as a stream with a hard 2 MB cap; `Content-Type` allowlist per use (`application/json`, `application/xml`, `application/atom+xml`, `application/rss+xml`, `text/xml`, `text/html`).
6. GitHub and DEV.to use fixed API hosts (no user-controlled host); only RSS and URL-metadata take arbitrary hosts.
7. XML via `fast-xml-parser` with entities disabled and size/depth limits; HTML metadata via a small parser limited to `<head>`; output text passes `sanitize.toPlainText()` and length caps.

Tests are table-driven: every blocked range, IPv6 forms, redirect to metadata IP, DNS answer with one public and one private address, slow-loris body, oversize, wrong content type, and a gzip bomb (the 2 MB cap applies to decoded bytes).

**GitHub rate limits**: unauthenticated GitHub API allows only 60 requests/hour per IP, and Amplify egress IPs are shared, so a read-only fine-grained token for **public data only** is stored as a backend secret (`var set GITHUB_TOKEN --secret`), used server-side. Anonymous previews are cached 15 min per username (R-IMP-10) so total upstream calls stay bounded regardless of traffic.

## 8. Image export (R-YB-4/5)

`lib/yearbook/layout.ts` is a pure function `layout(input, format) → boxes` (title lines wrapped with a measured-width algorithm using the bundled font metrics, max lines per format, ellipsis on overflow). `image.tsx` renders those boxes with `ImageResponse`. Determinism: bundled WOFF/TTF fonts, no `Date.now()`, no random, stable ordering. Golden test: render the demo yearbook in the three sizes, compare SHA-256 stored in the repo. Response headers: `Cache-Control: public, max-age=31536000, immutable` with `?rev=<revision>` in the URL for published; `private, no-store` for drafts.

## 9. Security and privacy design

- Data: RLS everywhere; grants minimal; the publishable key is the only key in the browser; `AMPLIFY_BACKEND_URL` and key reach the browser through build-time inlined public variables as the skill describes; `GITHUB_TOKEN`, OAuth secrets via `var set --secret`.
- Auth: password policy ≥ 12 chars; `requireEmailVerification` decided in the I1 spike (judge friction vs mistyped emails, risk R7); GitHub social sign-in for verification; sign-in rate limit is built into the backend (429).
- Web: CSP with nonces from Next, `connect-src 'self' <backend>`, `img-src 'self' data: https:` (user cover images are not loaded; none stored), `frame-ancestors 'none'`, HSTS, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` minimal. Amplify offers no headers in `amplify.jsonc`; set them in `next.config.ts`.
- Output encoding: React escaping; links only `http(s)`; no `dangerouslySetInnerHTML` (lint rule).
- Abuse: public routes capped (30 results, 1 source), per-user daily import caps stored in DB, Amplify managed firewall on by default.
- Access control (`aws amplifygen3 access-control`) is **not** used on the judging environment (must be public); it can protect any scratch preview environment.
- Logs: no tokens, no email addresses, no full payloads; import errors store a short code and message.

## 10. UX and visual direction

Mobile-first, editorial and warm. Not a stats dashboard.

- **Concept**: "a community yearbook": contributions as **cards with a visible source link** (like index cards / yearbook entries), category sections with a marginal label, year as a quiet divider. Tone: friendly, plain.
- **Type**: one serif for headlines (self-hosted, e.g. Fraunces), one sans for body (e.g. Inter), both via `next/font`. No monospace for prose.
- **Colour**: warm paper background, deep ink text, one marigold/terracotta accent for links and focus, one sage for success. Tokens in CSS variables, light only in the MVP (dark mode P1); contrast ≥ 4.5:1 verified.
- **Home**: hero with realistic demo card; two-experience split with a profile card and a yearbook image side by side; "what counts" as six real linked example entries; exclusions in a calm statement block, not a warning banner; how it works in three steps.
- **Contribution card**: category chip, title, 1–2 line description, role and date, **source links as the primary affordance** (always visible, never hidden behind hover), provenance and verified markers in dashboard only.
- **States**: skeletons for loading, helpful empty states ("Add your first contribution or import candidates"), plain-language errors (no stack traces), import status badges.
- **Accessibility**: semantic landmarks, skip link, visible focus rings, `prefers-reduced-motion` honoured, forms with labels and error summaries, 44px touch targets, link text that names the destination.
- **Process**: following the `frontend-design-workflow` skill, **2–3 home-page mockups are produced and one chosen by you before the home is built** (task 1.3). Evidence: screenshots at 360/768/1280, a recording for the publish flow.

## 11. Testing strategy

| Layer | Tooling | Covers |
|---|---|---|
| Unit | Vitest (`environment: node`) | domain validators, canonicalization, dedupe, counts, templates, layout, safe fetcher (with injected resolver), importers with recorded fixtures |
| Integration | Vitest + local Amplify stack through the Data API, one client per user (`A`, `B`, anon) | RLS matrix, publication rules, import idempotency, delete cascade, export completeness |
| End to end | Playwright against `local run` | home, sandbox flow, sign-up → create → import → approve → publish → public page, yearbook → download, unpublish → 404, delete |
| Accessibility | `@axe-core/playwright` | each page at 3 widths |
| Visual | Playwright screenshots + golden image hashes | home, profile, yearbook images |
| Static | `tsc --noEmit`, ESLint (incl. no-dangerouslySetInnerHTML), `local db lint --level error --fail-on error`, secret scan | CI gate |

Mocks only for external services (GitHub, DEV.to, feeds, Bedrock); never for the database or RLS. Importer tests use recorded real responses (sanitized fixtures) plus a fake resolver for SSRF cases. Node: the docs require **Node ≥ 24**; this machine has v26.15 via nvm, so the repo pins `engines`/`.nvmrc` to 24 and CI uses 24; avoid jsdom (known breakage risk on very new Node), use Playwright for UI behaviour.

## 12. Operations, cost, and free-plan constraints

- **Pausing**: on the free plan the backend pauses after 7 days without use and also when monthly BCU-hours or storage are exhausted; `backend resume` brings it back. Judging runs from week of 18 Jan to week of 22 Feb. Mitigation: a GitHub Actions scheduled workflow (the repo is public, so minutes are not a concern) calls `/api/health` once a day (6-day margin before the 7-day pause); app shows a friendly "waking up" state if the backend is paused; `docs/challenge/runbook.md` has the resume command and a pre-submission checklist. Branches count against a limit: keep only `preview` (and `production` if used).
- **Compute**: default max 1 BCU, 150 connections; server code uses a small pool via the Data API client (not a pool per request).
- **Cost log**: a script records `aws amplifygen3 app get` (BCU-hours, storage) weekly into `docs/challenge/cost-log.md` for the article. Expected cost: free plan; Bedrock, if ever enabled, is outside it (tiny, capped).
- **Deploy gates** (skill rules): local `npm run build` first; `deploy` (preview) after each increment; `deploy -e production` and any `--allow-destroy`, `local reset/destroy`, `backend user create/edit in production` only with your explicit yes.
- **Credentials**: the default AWS profile currently reports invalid/expired credentials, and Docker is not running. Both must be resolved before I1 (see tasks 1.1–1.2).

## 13. Risks

| ID | Risk | Likelihood / impact | Mitigation |
|---|---|---|---|
| R1 | Satori/resvg does not run on the Amplify Next adapter (wasm, fonts, bundle size). | Medium / High (R-YB-4) | Spike in I1 day 1 (task 1.7); fallback client-side render with the same layout module; images are P0 in I4, so there is time. |
| R2 | GitHub rate limits on shared IPs; PR search is rate-limited more strictly (search API 30 req/min authenticated). | High / Medium | Server token, 15-min DB cache, paginate with cursor, search PRs by `author:` + `is:merged -user:` queries with bounded pages. |
| R3 | Backend paused during judging. | High / High | Keep-alive workflow, friendly paused state, runbook, check `app get` before submission. |
| R4 | SSRF or XXE through RSS/URL metadata. | Medium / High | §7 fetcher, XML hardening, tests per range, no raw HTML rendering; independent review in I5. |
| R5 | RLS mistake exposing drafts or other users' rows. | Medium / High | Policy matrix test generated from §3, `db lint`, review each migration with the skill's checklist; test as A/B/anon on every table. |
| R6 | Scope creep into stats/gamification. | Medium / Medium | Guardrails G1–G5 checked in review; deny-list e2e test (R-HOME-4). |
| R7 | Email verification: unverified emails vs judge friction; shared no-reply sender may land in spam. | Medium / Medium | Decide in I1: default verification **off** (skill default), rely on GitHub sign-in for verified status and on private-by-default profiles; revisit if abuse appears. |
| R8 | Demo link rot (external example URLs). | Low / Medium | Demo URLs point to own domain pages or the project's docs; link checker in CI. |
| R9 | Free-plan limits on branches/BCU unknown for exact numbers. | Medium / Medium | Read `app get` after first deploy; log usage; keep one preview environment. |
| R10 | GitHub PR discovery is incomplete (merged PRs to others' repos, org-private visibility). | Medium / Low | State the limitation in UI ("public merged PRs we could find"), allow manual add. |
| R11 | Local stack needs Docker; image pull needs registry access; Node 26 on this machine vs docs' Node 24. | Certain / Low | Start Docker Desktop (or Finch), use Node 24 via nvm (needs install; ask first). |
| R12 | Time: Jan 15 deadline, ~4.5 weeks incl. holidays. | High / High | Vertical increments, cut list below, target submission by 8 Jan. |

**Cut list if time runs short** (in order): CSV export, QR, dark mode, Bedrock, i18n scaffolding polish, bulk-accept, yearbook portrait format. Never cut: RLS tests, safe fetcher tests, demo, sandbox flow, image export (one format minimum), LinkedIn draft.

## 14. Schedule (working back from 8 Jan)

| Window | Increment | Exit evidence |
|---|---|---|
| 14–18 Dec | I1 Foundation | home + demo + sign-up + local stack + preview deploy |
| 19–24 Dec | I2 Catalog | add/edit/publish, public profile, RLS matrix green |
| 26–30 Dec | I3 Importers | GitHub, DEV.to, RSS, review queue, SSRF tests |
| 31 Dec–3 Jan | I4 Yearbook | selection, narrative, 3 images, LinkedIn draft |
| 4–8 Jan | I5 Quality & Launch | security pass, a11y, pilot feedback, video, article, submission |
| 9–15 Jan | Buffer | fixes, resubmission margin |

## 15. V1 growth design (2026-12-15)

- **Trial → account.** `src/lib/store/migrateSandbox.ts` is pure and takes any `CatalogStore`-shaped target, so it is unit tested against the browser store. `SandboxBridge` keeps progress in `localStorage` (`giveback-sandbox-migration-v1`, bound to the user id), starts by itself on `?from=try`, and clears the trial only on `complete`. `trialKeys.ts` holds the shared keys and the `/try → /dashboard` path mapping.
- **Atomic saves.** Two plpgsql functions with `security invoker` and an empty `search_path`, so RLS policies apply to every statement and a failure rolls back the whole save. No `security definer` anywhere.
- **Opt-ins.** `profiles.discoverable` and `profiles.allow_indexing` (default false), readable by anon on published profiles through the existing row policy, writable by the owner through column grants.
- **Discover.** Server-rendered, reads at most 500 opted-in profiles and 1,000 of their public contributions, filters in `src/lib/discover/search.ts`. Dynamic because of `?q=`; one small query pair per visit, well inside 1 BCU.
- **Image versions.** `cardVersion()` hashes (FNV-1a) the layouts of all three formats; it is used in `og:image` and download links.
- **Funnel.** `analytics_events` (RLS on, no grants) written by `POST /api/events` with the service role, rate limited per IP; `scripts/funnel.sql` and `make funnel` read it. See `docs/analytics.md`.
- **Keep-alive.** GitHub Actions once a day. Alternative considered: EventBridge Scheduler with an API destination (near-zero cost, no 60-day inactivity rule) at the price of an extra stack, connection and IAM role; revisit if the repo goes quiet for weeks.
