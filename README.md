<div align="center">

# Giveback Atlas

**Celebrate what you shared. Inspire others to give back.** Gather the projects, articles, talks, tools and events you gave to your community, give each one a link people can follow, and turn your year into a story worth sharing.

There is **no score for generosity**: no rankings, streaks, commit or follower counts.

🌐 [Live app](https://giveback-atlas.amplify.app) · 👀 [Demo profile](https://giveback-atlas.amplify.app/u/demo) · 🧪 [Try it without an account](https://giveback-atlas.amplify.app/try) · 🗺️ [Discover people](https://giveback-atlas.amplify.app/discover)

[![CI/CD Pipeline](https://github.com/alazaroc/giveback-atlas/actions/workflows/pipeline.yml/badge.svg)](https://github.com/alazaroc/giveback-atlas/actions/workflows/pipeline.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-%E2%89%A524-brightgreen)
![AWS Amplify Gen 3](https://img.shields.io/badge/AWS-Amplify%20Gen%203-FF9900?logo=awsamplify&logoColor=white)
![Built with Kiro](https://img.shields.io/badge/built%20with-Kiro-5A3FFF)

</div>

> **Not** a GitHub stats dashboard, **not** a leaderboard, **not** a CV. It shows what you made available to others, not how busy or successful you look.

## Try it

No install and no account. **[Open the demo profile](https://giveback-atlas.amplify.app/u/demo)** to see what a finished profile and yearbook look like, then **[build your own year in the sandbox](https://giveback-atlas.amplify.app/try)**: everything stays in your browser until you sign up and choose to publish.

If you find the idea useful, ⭐ starring the repo helps others discover it.

## What makes it different

Year-in-review tools count things. This one collects **resources someone else can use**: an article to read, a repository to reuse, a talk to watch, an event to join. Each contribution has your role, its dates and the original links.

- **My Giveback Profile**: a permanent, searchable catalog of everything you approved, grouped by year and category, with a month-by-month timeline. Filters live in the URL, so any view is shareable.
- **My Year of Giving Back**: pick a favorite and a few highlights, write your story and thank-yous, optionally show plain counts, then download an image (1200×627, 1080×1080 or 1080×1350, with a QR code) and copy an editable LinkedIn post.
- **Imports that suggest, never decide**: public GitHub (your own repositories and pull requests merged into other people's projects), DEV and any RSS/Atom feed. Crossposts merge into one contribution; certification posts and cancelled talks get a gentle warning.
- **Discover**: an opt-in directory and world map. Search people and contributions by topic and category, newest first, and open the original resources.
- **Value first, account second**: try everything without an account; when something is approved, save it with email or Google and continue where you left off. The trial moves into the account safely and can be retried without duplicates.
- **Fill from a link**: paste the page of a talk, event or article and Amazon Bedrock (Nova 2 Lite) fills the form. The model only reads the text around your name, and the server keeps a field only if the page backs it: the quote must be on the page word for word and contain your name, the title must be on the page, and the role must fit the category. You see the quote and decide.
- **Links that stay honest**: every 3 days Amazon EventBridge asks the app to re-check the oldest-checked links. A checkmark means the link answered recently; a link that is gone says so.
- **Readable by machines**: each public profile carries schema.org JSON-LD (a `Person` and the list of what they shared), so search engines and AI tools can read it without scraping.
- **Share**: native share, copy link and LinkedIn on every profile and yearbook; social cards update when what the image shows changes.
- **Private by default**: publishing needs explicit consent; appearing in Discover and search-engine indexing are separate choices, offered pre-selected when you publish; unpublish, export (JSON, Markdown) or delete your account any time.
- **Privacy-light funnel**: a handful of anonymous step counts in our own database ([docs/analytics.md](docs/analytics.md)), no third-party analytics.

## How it works

1. **Collect**: import from GitHub, DEV or your blog, or add talks, events and tools by hand.
2. **Curate**: review candidates, merge duplicates, approve what's public.
3. **Share**: publish your profile, create your yearbook image and post.

## See it

![The home page: the generated yearbook image and the demo profile with its timeline](docs/images/screenshot-home.png)

![A Giveback Profile with its month-by-month timeline](docs/images/screenshot-profile.png)

<img src="docs/images/screenshot-fill-from-link.png" alt="Fill from a link: the form filled from an event page, with the quote it came from" width="420">

## Built on AWS Amplify Gen 3

One Amplify app: Next.js 16 hosted on Amplify, with Amplify's **managed PostgreSQL 17, sign-in and Data API**, all on the free Basic plan. The whole backend is [`amplify.jsonc`](amplify.jsonc) plus SQL [`migrations/`](migrations).

![Giveback Atlas architecture on AWS Amplify Gen 3](docs/architecture/architecture.png)

- **Authorization in the database**: row level security on every table. Visitors read only approved, visible items of published profiles; users read and write only their own rows.
- **Safe importers**: only public `https` URLs, DNS checked and pinned, private and metadata addresses refused, every redirect re-checked, time and size capped.
- **Deterministic images**: rendered on demand with `next/og` and embedded fonts, so the same yearbook always gives the same PNG and nothing is stored.
- **Nothing invented**: post drafts are templates filled only with your approved titles and links. The only AI call is "Fill from a link", and its answer is checked against the page before you see it.

More: [architecture and decisions](docs/architecture/overview.md).

## Run it yourself

Requirements: Node 24 or newer (`.nvmrc` pins 26, which CI uses), Docker or Finch, AWS CLI v2 with `aws amplifygen3`, and the Amplify skill for your coding agent (`aws agent-toolkit add-skill --skill-name aws-amplify`).

```bash
git clone https://github.com/alazaroc/giveback-atlas.git && cd giveback-atlas
make install    # npm ci
make dev        # local PostgreSQL + auth + Data API in Docker, Next.js on http://localhost:3000
make validate   # lint, typecheck, format check, unit tests
make test       # unit tests
make test-integration   # RLS matrix against the local backend (two users and anonymous)
make test-e2e   # Playwright flows, with axe checks at 360, 768 and 1280 px
make deploy-test   # deploy from your PC to the test environment (Amplify "preview")
```

Branches deploy through [GitHub Actions](.github/workflows/pipeline.yml): `develop` → test (Amplify `preview`), `main` → prod (Amplify `production`). Details: [development](docs/development.md) · [deployment](docs/deployment.md).

## What Giveback Atlas is not

- **Not a scoreboard**: no rankings, streaks, impact scores, star, commit or follower counts.
- **Not a CV**: certifications, courses, job titles and challenge participation as such are out.
- **Not an activity feed**: attending an event doesn't count; organizing, hosting, speaking or volunteering does.
- **Not automatic**: imports are suggestions you review. Nothing is published without your consent.

## Documentation

| Document                                                       | What it covers                                       |
| -------------------------------------------------------------- | ---------------------------------------------------- |
| [docs/architecture/overview.md](docs/architecture/overview.md) | Architecture, data model, security and decisions     |
| [docs/development.md](docs/development.md)                     | Local development, tests and project layout          |
| [docs/deployment.md](docs/deployment.md)                       | Environments, CI/CD, variables, costs and operations |
| [docs/product_brief.md](docs/product_brief.md)                 | Product brief and MVP scope                          |
| [docs/home_content.md](docs/home_content.md)                   | Editorial direction and home copy                    |
| [docs/challenge/](docs/challenge/)                             | Skill evidence and demo video script                 |
| [.kiro/specs/giveback-atlas/](.kiro/specs/giveback-atlas/)     | Requirements, design and tasks (Kiro spec)           |

## License

[MIT](LICENSE). Built with [Kiro](https://kiro.dev) and the AWS Amplify skill for the AWS Amplify Your Ideas competition.
