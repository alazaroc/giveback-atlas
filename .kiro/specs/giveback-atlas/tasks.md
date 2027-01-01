# Giveback Atlas — Tasks

Status as of 2026-12-14. Requirements in `requirements.md`, design in `design.md`. **[owner]** = needs Alejandro.

## Decisions taken

1. AWS profile `webs`, region **eu-west-1** (Amplify Gen 3 is not available in eu-south-2).
2. Node 24 via nvm, pinned in `.nvmrc`.
3. Category `#personal-expression`; judged URL = `production`; development on local + `preview`.
4. Repo public, MIT (the Rules require a public repo with an OSI license).
5. Database: Amplify managed PostgreSQL 17, not DynamoDB (design §2 A14).
6. `docs/giveback_audit_2025_2026.csv` is a private, git-ignored test fixture.
7. The MVP had no AI model. Since 2026-12-28 one feature uses Amazon Bedrock (Nova 2 Lite): "Fill from a link", checked against the page before it reaches the owner. Post drafts stay templates.

## Increment 1 — Foundation ✅

- [x] 1.1–1.3 Docker, AWS credentials, Node 24.
- [x] 1.4 Skill evidence started: `docs/challenge/skill-evidence.md` (aws-amplify v3 via `aws agent-toolkit get-skill-metadata`).
- [x] 1.5 Repo, MIT license, `.gitignore`, `.nvmrc`, README, Makefile with the standard targets.
- [x] 1.6 Next.js 16.5 + TypeScript + Tailwind 4, `local backend add`, `backend.auth` (appName, 10-char passwords).
- [x] 1.7 Spike R1: `next/og` renders on the Amplify adapter (verified on preview: 200 image/png). Output is byte-identical across renders.
- [x] 1.8 Spike R7: email verification stays off (default); profiles are private by default, so an unverified account can't publish anything it doesn't consent to.
- [x] 1.9 Home direction chosen by the agent (owner asked not to stop for mockups): warm editorial "yearbook" style, Fraunces + Inter, six category colors.
- [x] 1.10–1.11 Content catalog `src/content/en.ts`, home with all sections of `home_content.md`, no-JS rendering, metadata.
- [x] 1.12 Migrations with grants, RLS, policies, column grants; `db lint` clean.
- [x] 1.13–1.14 Sign-up, sign-in, sign-out; private profile onboarding with slug rules; dashboard shell.
- [x] 1.15 Demo profile and yearbook (static synthetic data, works without the database).
- [x] 1.16 `/try` sandbox (localStorage) and `/create`.
- [x] 1.17 `/api/health`, `/privacy`, `/about`, security headers.
- [x] 1.18 First preview deploy: https://preview-hqxa--giveback-atlas.amplify.app (1m 05s, 2 migrations).

## Increment 2 — Catalog ✅

- [x] 2.1 Category rules and validation (shared tools can't carry code links).
- [x] 2.2 Canonical URLs and keys.
- [x] 2.3 Contribution CRUD with filters, approve/draft, hide/show, delete; loading, empty and error states.
- [ ] 2.4 URL-sourced entries (read `og:` metadata from a pasted link). **Deferred to P1**: manual entry + importers cover the flow; the safe fetcher is ready.
- [x] 2.5 Duplicate suggestions on save with "add these links to it" merge.
- [x] 2.6 Publish with consent preview, `consent_at`, unpublish.
- [x] 2.7 Public profile: year → category groups, URL filters, anchors, visible links, optional counts, affiliations, 404 for private.
- [x] 2.8 OG images: yearbook images used as profile and yearbook previews.
- [x] 2.9 Export JSON + Markdown; hard account deletion (rows as user, auth user as service role).
- [x] 2.10 Sandbox → account bridge ("Bring them in" as drafts).
- [x] 2.11 RLS matrix (`tests/integration/rls.test.ts`, 7 tests).
- [x] 2.12 Verified on preview with the e2e suite (14/14).

## Increment 3 — Importers ✅

- [x] 3.1 SSRF-safe fetcher with table-driven tests.
- [x] 3.2 Import tables with policies.
- [x] 3.3 GitHub: own public non-fork repos + merged PRs to others' repos; rate-limit handling; optional `GITHUB_TOKEN`.
- [x] 3.4 DEV (crossposts keep the original as canonical).
- [x] 3.5 RSS/Atom with feed discovery, XXE refused.
- [x] 3.5b Private audit-CSV acceptance test.
- [x] 3.6 Idempotent candidates; skipped candidates don't come back.
- [x] 3.7 Review queue: accept, edit then accept, skip, merge into existing, bulk accept with confirmation, sources with status and "check again".
- [ ] 3.8 GitHub sign-in to mark imports as verified. Deferred: Google sign-in covers sign-in; verification by GitHub stays P1. Every import shows "not verified".
- [x] 3.11 Google sign-in reusing the shared PlayingAWS OAuth client (secret as Amplify backend secret). Live in `test`; `prod` after the owner adds the callback URL.
- [x] 3.9 Anonymous preview in `/try` with caps, per-IP limit and 15-minute shared cache.
- [x] 3.10 Review hints: certification, attendance-only, cancelled, challenge entries (from the audit data).

## Increment 4 — Yearbook ✅

- [x] 4.1 Yearbook tables with same-owner checks.
- [x] 4.2 Counts per category and year, off by default.
- [x] 4.3 Editor: highlights (max 12, reorder), favorite, headline, story, thanks, counts, preview, publish/unpublish.
- [x] 4.4 Public yearbook page.
- [x] 4.5 Three PNG formats, deterministic layout, profile URL and QR code.
- [x] 4.6 LinkedIn draft from approved data, editable, copy, warning for links not in the catalog.
- [x] 4.7 Sandbox yearbook with stateless image preview.
- [x] 4.8 Demo yearbook `/u/demo/2026`.
- [ ] 4.9 Optional Bedrock drafts (P1, off). Not planned before submission.

## Increment 6 — Discover and timeline ✅ (added 2026-12-14)

- [x] 6.1 Optional country on the profile (migration, column grants, RLS test).
- [x] 6.2 `/discover`: world map (Natural Earth 110m, server-rendered SVG) lit by countries of published profiles, people grouped by country plus "Country not shared".
- [x] 6.3 Month-by-month timeline on profiles and in the home hero; hero now shows the generated yearbook image.

## Increment 5 — Quality & Launch (in progress)

- [x] 5.1 Security: RLS matrix, `db lint`, headers, SSRF suite, no secrets in client. Pending: independent review by a fresh agent before 3 Jan.
- [x] 5.2 Privacy page; export and deletion verified end to end.
- [x] 5.3 axe at 360/768/1280 on public pages; mobile overflow bug fixed. Pending: new-user usability review.
- [x] 5.5 Keep-alive: an EventBridge rule calls `/api/links/check` every 3 days (`infra/scheduler.yaml`, runbook in `docs/deployment.md`).
- [ ] 5.6 Pilot with 5–10 community members. **[owner]**
- [x] 5.7 README, architecture diagram, docs, challenge folder.
- [x] 5.8 Production deploy: https://giveback-atlas.amplify.app (4 migrations, `db lint` clean, `SITE_URL` set).
- [x] 5.8b CI/CD deploys: `infra/github-deploy-policy.json` attached to the shared GitHub role (2026-12-15). Pending: first green run in Actions after the push.
- [ ] 5.9 Video (script in `docs/challenge/video-script.md`). **[owner]** records/approves narration.
- [ ] 5.10 Article (EN/ES drafts in the blog repo). **[owner]** video ID, cost on submission day; publish on Builder Center.
- [ ] 5.11 Submission: Builder Center project, `#personal-expression`, links. **[owner]** by 8 Jan. Feature freeze 3 Jan.

## Increment 7 — V1 product review (branch `feature/v1-growth`)

- [x] 7.0 Audit: `/discover` missing on `origin/main` because deploys came from the CLI; preview browser audit clean.
- [x] 7.1 P0 migration `v1_growth_discover_prefs_atomic_saves_analytics` (opt-ins, atomic save functions, funnel table).
- [x] 7.2 P0 recoverable, idempotent trial migration with id remapping, retry and discard (`migrateSandbox`, `SandboxBridge`).
- [x] 7.3 P0 trial without gate, contextual invitation with the agreed copy, `from=try` for email and Google, continue where you left off.
- [x] 7.4 P1 share bar, "Create your own" and Discover link on profiles and yearbooks; image `?rev=` from what it shows.
- [x] 7.5 P1 Discover: opt-in only, search and category filter, resource links, empty and low-user states.
- [x] 7.6 P1 robots: per-profile indexing opt-in, preview closed, sitemap of opted-in profiles.
- [x] 7.7 P1 funnel events, `make funnel`, privacy page and `docs/analytics.md`.
- [x] 7.8 P1 one-field start for GitHub and blog on `/create`.
- [x] 7.9 P2 story prompts from the owner's own items.
- [x] 7.10 Tests: unit (migration, Discover, robots, image version, prompts), RLS (atomic saves, opt-ins, funnel), e2e (start page, trial → account, Discover opt-in, share).
- [ ] 7.11 Deploy preview and run e2e there. Then **[owner]** review preview, push branches, merge to `develop` → `main`.
- [ ] 7.12 **[owner]** yes to enable Google in production (add `socialProviders` to `env.production`).
