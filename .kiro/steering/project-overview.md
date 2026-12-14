---
inclusion: always
---

# Giveback Yearbook

Public catalog and yearly yearbook of community contributions. Built for the AWS Amplify Your Ideas competition (#personal-expression).

## Non-negotiable product rules

- No scores, rankings, streaks, commit/star/follower counts or certifications. Counts are optional, per category, off by default.
- Every public contribution has a working source link. Nothing is invented: imports are candidates the owner reviews; drafts use only approved data.
- Exactly six categories (see `src/lib/domain/types.ts`). No mentoring category.
- Private by default. Publishing needs explicit consent (`consent_at`).
- All user-facing copy is English and lives in `src/content/en.ts`. Code and docs in English.

## Stack and conventions

- AWS Amplify Gen 3 only (`amplify.jsonc`, `aws amplifygen3`). Never Gen 2 (`ampx`, `amplify/backend.ts`). Use the `aws-amplify` skill.
- Next.js 16 App Router + TypeScript + Tailwind 4. Read `node_modules/next/dist/docs/` before using a Next API (see `AGENTS.md`).
- Database: managed PostgreSQL 17. Schema only through new files in `migrations/`; each table with grants, RLS and policies. Never edit an applied migration.
- Authorization in RLS. Browser and server code call the Data API as the user. `service_role` only in `src/lib/backend/admin.ts` (account deletion, public cache).
- Outbound HTTP only through `src/lib/net/safeFetch.ts`.
- Region `eu-west-1`, AWS profile `webs`. `production` deploys need the owner's yes.
- Makefile targets follow the owner's convention: `lint`, `lint-fix`, `fix`, `format`, `quality-check`, `validate`, `test`.
- Unit tests for pure modules; RLS changes need a case in `tests/integration/rls.test.ts`; user flows in `tests/e2e/`.
