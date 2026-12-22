# Development

## Requirements

- Node 24 or later (`.nvmrc` pins 24).
- Docker Desktop or Finch (`AWS_AMPLIFY_CONTAINER_RUNTIME=finch`).
- AWS CLI v2 with `aws amplifygen3`. Install the Amplify skill for your coding agent: `aws agent-toolkit add-skill --skill-name aws-amplify`.

## Run locally

```bash
make install
make dev      # aws amplifygen3 local run: PostgreSQL, auth and Data API in Docker, migrations applied, Next.js on :3000
```

`local run` sets `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` for the dev server and trusts its origin. Mail sent by the local auth server is visible in Mailpit (URL printed by `local run`).

## Tests

| Command                  | What it runs                                                                                                                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `make test`              | Unit tests (Vitest): validation, canonical URLs, duplicates, safe fetcher, importers with recorded fixtures, layout, post drafts, export.                                                                                                   |
| `make test-integration`  | RLS matrix against the local backend as two users and anonymous. Creates and deletes its own users.                                                                                                                                         |
| `make test-e2e`          | Playwright: home sections, no scoring language, no-JS rendering, axe at 360/768/1280 px, demo filters, sandbox flow, sign-up → publish → unpublish → delete. `E2E_BASE_URL=https://… make test-e2e` runs it against a deployed environment. |
| `make validate`          | Lint, typecheck, format check and unit tests (what CI runs).                                                                                                                                                                                |
| `make lint-db ENV=local` | Amplify's database lint (RLS, grants).                                                                                                                                                                                                      |

`tests/unit/audit-fixture.test.ts` runs only when the owner's private research file `docs/giveback_audit_2025_2026.csv` exists. It is git-ignored and never published.

## Schema changes

```bash
make migration DESC="add something"   # writes migrations/<timestamp>_add_something.sql
aws amplifygen3 local migration apply
```

Never edit an applied migration. Each new table needs its grants, `enable row level security` and policies in the same file.

## Project layout

```
src/app/            routes: home, /create, /try (the sign-up window), /dashboard/*, /u/[slug], /u/[slug]/[year], API routes
src/components/     cards, yearbook view, workspace panels (shared by /try and /dashboard)
src/content/        all user-facing copy (en.ts) and the synthetic demo (demo.ts)
src/lib/domain/     types, category rules, validation, publication rules, review hints
src/lib/dedupe/     canonical URLs and keys, duplicate suggestions, link merging
src/lib/net/        SSRF-safe fetcher, IP ranges, sanitizing
src/lib/import/     GitHub, DEV and RSS/Atom importers
src/lib/yearbook/   card layout, PNG rendering, LinkedIn draft
src/lib/store/      CatalogStore: sandbox (localStorage) and account (Data API) implementations
migrations/         the database schema
tests/              unit, integration (RLS) and e2e (Playwright)
```

Regenerate embedded fonts with `python3 scripts/embed-fonts.py <path-to-@fontsource>` if they change.
