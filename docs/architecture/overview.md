# Architecture

![Giveback Atlas architecture](architecture.png)

Source: [architecture.drawio](architecture.drawio), generated from [spec.json](spec.json) with the `aws-diagram-style` generator.

## One Amplify Gen 3 app

Everything is one AWS Amplify Gen 3 app described by [`amplify.jsonc`](../../amplify.jsonc) and [`migrations/`](../../migrations):

| Part     | What it does                                                                                                                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hosting  | Next.js 16 (App Router) built by `@aws-amplifygen3/adapter-nextjs`. Marketing pages and the workspace shells are prerendered; profile, yearbook, image and API routes render on demand. Managed firewall and HTTPS by default. |
| Auth     | Amplify's managed sign-in (email and password, minimum 10 characters). The browser client keeps the session in a first-party cookie so route handlers can read it with `createServerAuth`.                                     |
| Data API | PostgREST-compatible API over PostgreSQL 17. The browser and server code call it as the signed-in user or as `anon`; row level security decides every row.                                                                     |
| Database | PostgreSQL 17 with RLS on every table, created and changed only through migrations.                                                                                                                                            |

No Lambda functions, S3 buckets, DynamoDB tables, Cognito pools or AI models are used. Environment: `preview` for development and integration, `production` for the public URL.

## Data model

Defined in [`migrations/`](../../migrations). Owner columns are `text default auth.uid()` referencing `auth."user"` with `on delete cascade`, so deleting the auth user removes everything they own.

| Table                                  | Purpose                                                                                                           | Public read                                                                                                                                                        |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `profiles`                             | slug, name, bio, affiliations, publication and consent, per-category count visibility                             | only `is_published`, and only granted columns (no consent time)                                                                                                    |
| `contributions`                        | category, role, title, description, dates with precision, editorial status, visibility, provenance, canonical key | approved ∧ visible ∧ owner published                                                                                                                               |
| `contribution_urls`                    | one or more links per contribution, one canonical                                                                 | when the parent contribution is public                                                                                                                             |
| `import_sources` / `import_candidates` | what the owner imported and the review state of each candidate                                                    | never                                                                                                                                                              |
| `yearbooks` / `yearbook_features`      | yearly headline, story, thanks, favorite, ordered highlights, count visibility, post draft                        | any non-hidden year of a published profile (a year without a row uses defaults); features only for public items; `hidden_years()` exposes only hidden year numbers |
| `public_fetch_cache`                   | 15-minute cache of public upstream results                                                                        | never (service role only)                                                                                                                                          |

Server-only columns (`contributions.verified`, `profiles.is_demo`, `profiles.verified_github_login`) have no user grants. The authorization matrix is tested in [`tests/integration/rls.test.ts`](../../tests/integration/rls.test.ts).

## Decisions

| Decision                                       | Why                                                                                                                                                                                                               | Rejected                                                                                                                                                          |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Amplify Gen 3 managed PostgreSQL, not DynamoDB | Included in the free Basic plan; sign-in and RLS work together (`auth.uid()` in policies), so authorization lives in the database. The data is relational (profile → contributions → links, yearbook → features). | DynamoDB through a `custom` integration: outside the Amplify plan, needs `full` role-permissions mode, and authorization would have to be rebuilt in server code. |
| Images rendered on demand with `next/og`       | Deterministic, no storage, same engine for Open Graph previews. Fonts are embedded as base64 so rendering never touches the filesystem.                                                                           | S3 integration (an extra bucket to own and pay for); headless Chromium.                                                                                           |
| Importers as route handlers                    | User-triggered, bounded by the 60 s function limit, results returned to the browser, which saves candidates as the user (RLS).                                                                                    | Lambda + EventBridge Scheduler: extra IaC and cost; scheduled sync is not needed for the MVP.                                                                     |
| The demo is static data                        | `/u/demo` and its yearbook work even if the free-plan backend is paused, which protects the competition's ship gate.                                                                                              | Seeding a demo user in every environment.                                                                                                                         |
| Anonymous sandbox in `localStorage`            | Judges and visitors try the full flow without an account and without anonymous database writes.                                                                                                                   | Anonymous database sessions.                                                                                                                                      |
| Template post drafts, no model                 | Nothing can be invented; no model cost or approval.                                                                                                                                                               | AI-generated drafts.                                                                                                                                              |
| Dates with precision (year, month, day)        | People often remember only the month or year of a talk or project; the real audit data showed it.                                                                                                                 | Forcing a full date.                                                                                                                                              |

## Security

- **RLS** on every table, `(select auth.uid())` in policies, UPDATE with `using` and `with check`, column grants for anonymous reads. `aws amplifygen3 db lint` reports no RLS errors.
- **SSRF protection** in [`src/lib/net/safeFetch.ts`](../../src/lib/net/safeFetch.ts): `https` only on port 443, no IP literals or credentials, DNS resolved and every answer checked against private, loopback, link-local (metadata), CGNAT, multicast and IPv6 equivalents, the connection pinned to the validated address, manual redirects re-validated at each hop (max 3), 8 s timeout, 2 MB cap while streaming, content-type allowlist. XML is parsed with entity processing off and DTDs refused.
- **Hostile content**: imported text is stripped to plain text, length-capped and stripped of control characters; links render only for `http(s)` with `rel="noopener noreferrer nofollow ugc"`.
- **Headers** from `next.config.ts`: CSP (backend origin in `connect-src`), HSTS, `X-Frame-Options: DENY`, `nosniff`, strict referrer policy.
- **Abuse limits**: per-IP and per-user import limits, anonymous imports capped at 30 items, image previews rate-limited and size-capped.
- **Secrets**: only the publishable key reaches the browser. `GITHUB_TOKEN` (optional, public data only) is a backend secret set with `aws amplifygen3 var set --secret`.
