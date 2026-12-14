# Giveback Yearbook — product brief and MVP backlog

**Version:** 0.1, 2026-12-13. **Purpose:** a public, link-rich catalog of community contributions and a yearly shareable narrative. No leaderboard, personal success score, or certification metric.

## Product principle

**Celebrate what you shared, not what you achieved.** People can discover a project, read an article, watch a talk, or attend a community event by following its actual source links. Respect contributions regardless of volume. Show optional counts by category, never weighted impact scores.

## Experiences

1. **My Giveback Profile** — searchable, public, evergreen portfolio of every contribution the owner has approved for publication, grouped by year and category. Titles, short descriptions, personal role, dates, source links, duplicate-prevention, optional year/category counts, and per-contribution visibility. Owner controls and may unpublish/delete profile.
2. **My Year of Giving Back** — optional annual editorial selection with a human-authored highlight, thanks, one or more auto-drafted social posts, and deterministic downloadable image exports. The full catalog is not reduced to the highlighted items. 2025 vs. 2026 comparison is explicitly a later enhancement, not MVP gate.

## Taxonomy

- `open_source_projects`: original publicly available and reusable OSS projects, with real repository URLs.
- `open_source_collaborations`: accepted PRs or substantive published contributions to third-party OSS projects; do not aggregate commits, opened issues or raw activity. Verify author and external ownership.
- `shared_apps`: publicly accessible tools/apps with private code, with public application URLs; no private repository exposure.
- `articles_resources`: published educational articles, guides, tutorials, slides and videos. Crossposts are alternative URLs of a *single* canonical contribution.
- `talks_workshops`: **delivered** talks, public workshops, webinars with corroborating event/recording link; scheduled/cancelled talks excluded.
- `community_events`: events organized, volunteered or hosted, with corroborating event URLs; attending alone excluded.

Badges like AWS Community Builder / Kiro Ambassador can decorate the user bio, but must not be added as scored contributions. **Do not create a mentoring category**, personal certifications, courses, employment accomplishments, challenge participation as such, rankings, stars, commits, open issues, or generic follower counts.

## MVP acceptance — all P0 except annual comparison

### Onboarding and ownership
- [ ] Anonymous user can preview public GitHub imports and create sample yearbook; publishing/editing requires identity verification.
- [ ] Registered user can claim only a profile they own and edit only their records. Public profile requires explicit opt-in.
- [ ] Profile can be unpublished and deleted; export as JSON/CSV or Markdown as practical.

### Catalog
- [ ] Add/edit/hide/delete any individual contribution; multiple source URLs and user-curated description/title.
- [ ] Full public profile displays **all approved entries**, searchable, filterable by year/category and link-accessible.
- [ ] Dedupe cross-posted articles and related resources; ask user before merging.
- [ ] Date handling distinguishes first published date from major updates and imported-at timestamp. Never count reimport as new contribution.
- [ ] Clear provenance: automatically discovered, URL-sourced, or user-declared. No invented user counts or claims.

### Importers
- [ ] GitHub public: owned OSS repos and accepted PRs to third-party repos, reviewed before inclusion. Exclude own-repo PRs, private content, raw commits, issues and stars.
- [ ] DEV.to by username + RSS/Atom by blog URL; fetch canonical URLs, dates, titles, descriptions; preserve alternative URLs.
- [ ] Manual contributions and links for talks, community events, publicly accessible private-code apps and other sources.
- [ ] Import error/empty/rate-limit handling, source status and safe retry.
- [ ] Generic webpage AI extraction is **optional**, never fabricate facts from a link.

### Sharing
- [ ] Two annual outputs: link-rich evergreen public profile and curated yearbook.
- [ ] Yearbook lets user choose featured items, narrative, a favorite contribution and thank-yous; choose show/hide per-category counts.
- [ ] Accurate deterministic images (e.g. PNG 1200x627, 1080x1080, 1080x1350), with legible typography and source URLs discoverable via profile QR/short URL if desired.
- [ ] Editable/copyable LinkedIn post, factual source-based output, human review before use; no direct LinkedIn publishing needed.
- [ ] Public links with correct metadata/OG previews; avoid publicly indexing drafts or unclaimed profiles.

### Privacy/security
- [ ] Cross-user authorization enforced in backend, not just UI.
- [ ] Default unpublished; never infer or disclose private GitHub repo names or activities. Private repo ownership not required to list a **public** app with user provided URL.
- [ ] Validate external URLs and sanitize/escape retrieved content; protect fetchers against SSRF, avoid fetching internal hostnames/addresses, cap payload size, timeouts, redirects, rate limits.
- [ ] Public project/year preview with demo seed data, no real person's profile published without consent.
- [ ] Accessible, responsive, localization-ready; error/loading/empty states, unit/e2e tests, deletion capability.

### Contest delivery
- [ ] Public AWS Amplify deployment (free plan within quota) and original challenge-created application.
- [ ] Read current rules, skills used, README+public GitHub license, short (<3 min) demo, 500+ word project article, trace costs.
- [ ] Aim to submit by **15 Jan 2027** due contradictory dated rules previously encountered; recheck official portal.

## Implementation architecture

Amplify Gen 3 hosting/auth/PostgreSQL for canonical product records and privacy/ownership. API backend imports and merges, optionally AWS Bedrock for short editable stories; image export is deterministic server-side HTML/SVG/OG -> PNG. GitHub importer public mode first; authenticated private contribution aggregates and GitHub App permissions are *not* MVP mandatory. Avoid long-running AI agents and per-user EC2. Cache imported public metadata with revalidation.

### Data model minimal fields

- `User`: ID, authentication identity, profile slug, public_opt_in, default_count_visibility, bio, badge affiliations, locale, deleted_at.
- `Contribution`: id, owner_id, category, role, title, description, first_published_at, last_updated_at, visibility, provenance_status, source_platform, canonical_key, editorial_status, created_at, updated_at.
- `ContributionURL`: id, contribution_id, url, kind (`app`,`repo`,`article`,`event`,`recording`,`slides`,`other`), canonical, verified_at.
- `ImportSource`: id, owner_id, type, username_or_url, last_checked_at, cursor, status, error, authorized_scope.
- `ImportCandidate`: id, import_source_id, external_id, parsed_metadata, suggested_contribution_id, review_state, imported_at.
- `Yearbook`: id, owner_id, year, featured_contribution_ids, narrative, acknowledgments, show_counts, publication_state, revision, created_at.
- `Asset`: id, yearbook_id, format, storage_key, created_at, source_revision.

Dedupe on canonical URL/external ID/content key, not title alone. Have RLS/authorization across User, Contribution, URL, Yearbook and Asset, with read-public only when owner and item publication state allow.

### Routes

`/` purpose & what counts/doesn't; `/create` onboarding; `/dashboard` private management; `/dashboard/contributions`; `/dashboard/imports`; `/dashboard/yearbook/[year]`; `/u/[slug]` evergreen public profile; `/u/[slug]/[year]` yearbook; `/privacy` and `/about`.

## Sprint order for a Jan 2027 hackathon

1. **Foundation & UX:** home, auth, database, seed demo, manual add/edit, full public profile and privacy controls. (These must ship first.)
2. **Importers:** GitHub public OSS & merged external PR; DEV.to/RSS, duplicates and review queue.
3. **Yearbook & sharing:** choose featured, count toggle, narrative editor, predictable image exports and copyable LinkedIn post, OG tags.
4. **QA & contest:** authorization, broken links, duplicate crossposts, accessibility, mobile, deployment, cost guardrails, user feedback, video & article.
5. **Post-MVP:** 2025 vs. 2026 comparison, bespoke Builder Center/Sessionize imports, professional-growth mode, richer story themes.

## User-research and success

Pilot with ~5-10 members of volunteer tech communities. Assess (a) first profile completed in <10 minutes, (b) every highlighted contribution contains working source URL, (c) no false claims or duplicate counts, (d) at least some users share the output and receive meaningful clicks. No popularity leaderboard. Admin metrics should focus on import completion, links clicked, opt-in and user satisfaction, not weighted contribution scores.

## Prepared audit seed

`giveback_audit_2025_2026.json` / `.csv` are **non-exhaustive, pre-publication research data**, not a public profile. Candidate entries require owner verification, dates might be first release or later updates, and confirmed links alone do not prove independent contributions. External merged PR discovery and a complete talk catalog still require separate verification.
