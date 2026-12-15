# Privacy-light funnel

We count a few steps to learn whether the product works, without a third-party analytics platform and without personal data.

## What is recorded

One row in `public.analytics_events` per step:

| Column        | Value                                                                   |
| ------------- | ----------------------------------------------------------------------- |
| `event`       | One of the steps below (checked by the database)                        |
| `visitor`     | A random id kept in the browser's local storage (`giveback-visitor`)    |
| `detail`      | Optional coarse detail: import source, image format, link kind, channel |
| `environment` | `local`, `preview` or `production`, from `SITE_URL`                     |
| `day`         | The date. The exact time is kept only as `created_at` for ordering      |

Never recorded: user ids, emails, names, contribution titles, URLs, IP addresses or user agents.

| Step                          | Fired when                                                           | `detail`                           |
| ----------------------------- | -------------------------------------------------------------------- | ---------------------------------- |
| `landing_visit`               | The home page is shown                                               |                                    |
| `trial_started`               | The trial creates its browser-only catalog (once per browser)        |                                    |
| `import_completed`            | An import returns at least one item                                  | `github`, `devto`, `rss`           |
| `first_contribution_approved` | The catalog goes from zero to one approved, visible item (once)      |                                    |
| `yearbook_previewed`          | The yearbook page preview opens or an image is created               | `sandbox`, `account` or the format |
| `signup_started`              | The trial's sign-up invitation is clicked, or a sign-up is submitted | `trial`, `email`, `google`         |
| `signup_completed`            | An email sign-up succeeds, or Google returns from sign-up (once)     | `email`, `google`                  |
| `profile_published`           | The owner publishes the profile (once per browser)                   |                                    |
| `share_link_generated`        | Copy link, native share or LinkedIn share on a public page           | `copy`, `native`, `linkedin`       |
| `resource_opened`             | A link to an original resource is clicked                            | the link kind (`repo`, `article`…) |

## How it works

- `src/lib/analytics/client.ts` sends the step with `navigator.sendBeacon` to `POST /api/events`. It never throws and does nothing when the browser sends Do Not Track or Global Privacy Control.
- `src/app/api/events/route.ts` validates the step, the id and the detail, rate-limits by IP (the IP is not stored) and inserts with the service role. It always answers `204`.
- The table has RLS on and no grants for `anon` or `authenticated`, so no browser can read or write it directly (covered in `tests/integration/rls.test.ts`).

## Reading the funnel

```bash
make funnel ENV=prod   # or ENV=test for preview
```

It runs [`scripts/funnel.sql`](../scripts/funnel.sql): distinct browsers and events per step over the last 30 days. A browser is not a person: the same person on two devices counts twice, and clearing storage resets the id. Treat the numbers as directions, not exact figures.

## Cost

Each step is one small insert into the managed PostgreSQL that is already part of the Amplify plan. No extra service and no extra bill.
