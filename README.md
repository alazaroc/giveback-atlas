<div align="center">

# Giveback Yearbook

**Celebrate what you shared. Inspire others to give back.**

A link-rich public profile of the projects, articles, talks, tools and events you gave to your community, and a yearly yearbook you can share as an image and a post.

🌐 [Try the demo](https://preview-hq5u--giveback-yearbook.amplify.app/u/demo) · 🧪 [Try it without an account](https://preview-hq5u--giveback-yearbook.amplify.app/try)

[![CI](https://github.com/alazaroc/giveback-yearbook/actions/workflows/pipeline.yml/badge.svg)](https://github.com/alazaroc/giveback-yearbook/actions/workflows/pipeline.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-%E2%89%A524-brightgreen)
![AWS Amplify Gen 3](https://img.shields.io/badge/AWS-Amplify%20Gen%203-FF9900?logo=awsamplify&logoColor=white)
![Built with Kiro](https://img.shields.io/badge/built%20with-Kiro-5A3FFF)

</div>

> **Not** a GitHub stats dashboard, **not** a leaderboard. No scores, no streaks, no commit or follower counts. There is no score for generosity.

## Why

Year-in-review tools count things: commits, badges, followers. They make busy years look impressive and quiet, generous years look small. What actually helps a community is the resource someone else can use: an article to read, a repository to reuse, a talk to watch, an event to join.

Giveback Yearbook collects those resources, gives each one the link people can follow, and turns your year into a story you choose to share.

## What you get

- **My Giveback Profile**: a searchable, permanent catalog of every contribution you approved, grouped by year and category, each with your role, dates and original links. Filters live in the URL, so any view is shareable.
- **My Year of Giving Back**: pick your highlights and one favorite, write your story and thank-yous, optionally show plain counts per category, then download a 1200×627, 1080×1080 or 1080×1350 image and copy an editable LinkedIn post.
- **Importers that suggest, never decide**: public GitHub (your own repositories and pull requests merged into other people's projects), DEV and any RSS/Atom feed. Results are candidates you review; crossposts merge into one contribution with all its links.
- **Six categories, clear exclusions**: open-source projects, open-source collaborations, shared tools (public apps with private code), articles and resources, talks and workshops, community and events. Certifications, courses, raw activity counts and passive attendance are out.
- **Private by default**: publishing needs explicit consent; unpublish, export (JSON and Markdown) or delete your account at any time.
- **Try it without an account**: the `/try` sandbox runs the whole flow in your browser; nothing reaches the database.

## How it works

![Giveback Yearbook architecture on AWS Amplify Gen 3](docs/architecture/architecture.png)

- **One Amplify Gen 3 app**: Next.js 16 (App Router, TypeScript) hosted on Amplify, with Amplify's managed PostgreSQL 17, sign-in and Data API as the backend.
- **Authorization in the database**: every table has row level security. Anonymous visitors read only approved, visible items of published profiles; users read and write only their own rows. Server-only columns (verification, demo flag) have no user grants. 7 integration tests prove it as two users and anonymous.
- **Safe importers**: server routes fetch only public `https` URLs, resolve DNS and refuse private, loopback and metadata addresses (including DNS rebinding), re-check every redirect, cap time and size, and parse XML without entities. Results are cached for 15 minutes.
- **Deterministic images**: the yearbook card is laid out by a pure function and rendered with `next/og` and embedded fonts, so the same data always gives the same PNG. No file storage needed.
- **Nothing invented**: post drafts are templates filled only with your approved titles, links and the counts you chose. No AI model is called.

## Run it yourself

Requirements: Node 24+, Docker (or Finch) and AWS CLI v2 with the Amplify skill (`aws agent-toolkit add-skill --skill-name aws-amplify`).

```bash
make install        # npm ci
make dev            # local Amplify backend in Docker + Next.js on http://localhost:3000
make validate       # lint, typecheck, format check, unit tests
make test-integration   # RLS matrix against the local backend
make test-e2e       # Playwright flows (needs make dev running)
make deploy         # build check + aws amplifygen3 deploy (preview environment)
```

Configuration and deployment details: [docs/development.md](docs/development.md) and [docs/deployment.md](docs/deployment.md).

## Documentation

| Document                                                         | What it covers                                        |
| ---------------------------------------------------------------- | ----------------------------------------------------- |
| [docs/architecture/overview.md](docs/architecture/overview.md)   | Architecture, data model, security and decisions      |
| [docs/development.md](docs/development.md)                       | Local development, tests and project layout           |
| [docs/deployment.md](docs/deployment.md)                         | Amplify environments, variables, costs and operations |
| [docs/product_brief.md](docs/product_brief.md)                   | Product brief and MVP scope                           |
| [docs/home_content.md](docs/home_content.md)                     | Editorial direction and home copy                     |
| [docs/challenge/](docs/challenge/)                               | AWS Amplify Your Ideas submission material            |
| [.kiro/specs/giveback-yearbook/](.kiro/specs/giveback-yearbook/) | Requirements, design and tasks (Kiro spec)            |

## License

[MIT](LICENSE). Built with [Kiro](https://kiro.dev) and the AWS Amplify skill for the AWS Amplify Your Ideas competition.
