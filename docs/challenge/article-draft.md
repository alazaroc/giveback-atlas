# Giveback Yearbook: a year in review that refuses to count

> Draft for AWS Builder Center. Category: **#personal-expression**. Replace the `[TODO]` items before publishing; every number must be re-measured on submission day.

Links: [live app](https://preview-hq5u--giveback-yearbook.amplify.app) · [code](https://github.com/alazaroc/giveback-yearbook) · [demo video] [TODO]

## The problem

Every December my feeds fill with year-in-review cards: commits pushed, badges earned, followers gained. I take part in tech communities as a volunteer, and those cards never show what actually helped someone: the article they read, the repository they reused, the talk they watched, the meetup they found. Busy years look impressive, generous years look small.

I wanted a place to collect what I gave back, with a link anyone can follow, and to share it once a year without turning it into a contest.

## What I built

Giveback Yearbook has two experiences that share one catalog:

- **My Giveback Profile**: a permanent, searchable list of everything I approved, grouped by year and category (open-source projects, collaborations, shared tools, articles, talks and community events). Each item has my role, dates and the original links.
- **My Year of Giving Back**: I pick a favorite and a few highlights, write a short story and thank the people involved, optionally show plain counts per category, and get an image in three sizes plus an editable LinkedIn post.

Imports from public GitHub, DEV and any RSS feed only _suggest_ candidates; I review each one. There are no scores, rankings or streaks anywhere, and the post draft is filled only with my approved titles and links. Anyone can try the whole flow at `/try` without an account; nothing leaves the browser until you sign up.

## How it is built

It is one app on the new AWS Amplify (Gen 3): Next.js 16 hosted on Amplify, with Amplify's managed PostgreSQL 17, sign-in and Data API as the backend. The whole infrastructure is `amplify.jsonc` plus three SQL migrations. I developed against the local Amplify stack in Docker and deployed to a preview environment with one command.

Authorization lives in the database. Every table has row-level security: a visitor sees a contribution only if it is approved, visible and its owner published the profile. My Playwright test publishes a profile, opens it as an anonymous visitor, unpublishes it and gets a 404 on the next request, with no cache logic in the app.

The importers fetch URLs that users type, so they are a classic SSRF target. The fetcher only allows `https`, resolves DNS itself, refuses private and metadata addresses (even if only one of several answers is private), pins the connection to the address it checked and re-validates every redirect.

Images are rendered on demand with `next/og` from a pure layout function and embedded fonts, so the same yearbook always produces the same PNG and nothing needs to be stored.

## My "aha" moment

[TODO: confirm or replace with your own.] I tested the importer rules against a list of my own real contributions and the dates broke first: for many talks and projects I only knew the month or the year. Forcing a full date would have meant inventing one, which is exactly what the app promises not to do. Dates now carry their precision (year, month or day), and the profile shows "Mar 2026" instead of a fake day.

## A tip for builders

Write your access rules as SQL policies and test them as real users through the Data API, not as an admin. The Amplify skill's checklist (grant, enable RLS, one policy per operation, `with check` on updates) caught mistakes before they existed, and `aws amplifygen3 db lint` confirms nothing is exposed.

## What I learned and would do differently

[TODO: your own words.] Starting from a written spec helped me keep the scope honest. I would design the demo data first: a fictional profile served as static data keeps the demo alive even if the free-plan backend pauses after a week without visits.

## What it costs to run

The app is on the free Amplify Basic plan (USD 0 per month), which includes hosting, compute, the database and sign-in up to monthly allowances; there is no overage on Basic. Measured on [TODO date]: [TODO] BCU-hours of backend compute this month (allowance 100) and [TODO] vCPU-hours of compute (allowance 5). Outside the plan, only CloudWatch Logs could cost money above the 5 GB free tier. No other AWS service is connected.

## Try it

Open the [demo profile](https://preview-hq5u--giveback-yearbook.amplify.app/u/demo), then build your own year at [/try](https://preview-hq5u--giveback-yearbook.amplify.app/try). What did you give back this year?
