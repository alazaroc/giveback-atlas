# Deployment and operations

The app runs on AWS Amplify Gen 3, account profile `webs`, region `eu-west-1` (Amplify Gen 3 is not available in `eu-south-2`).

| Environment  | URL                                                                                                | Use                                |
| ------------ | -------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `preview`    | [preview-hq5u--giveback-yearbook.amplify.app](https://preview-hq5u--giveback-yearbook.amplify.app) | development and integration checks |
| `production` | created on the first production deploy                                                             | the public URL for the competition |

Each environment has its own database and its own users. Nothing is copied between them.

## Deploy

```bash
make deploy                      # validate, local build, then aws amplifygen3 deploy (preview)
make deploy ENV=production       # asks for confirmation first
```

A deploy uploads the working tree (minus `.gitignore` paths), applies pending migrations, then builds and publishes. Check the result:

```bash
curl -s https://preview-hq5u--giveback-yearbook.amplify.app/api/health      # {"ok":true,"backend":"ok"}
aws amplifygen3 db lint --env preview --profile webs --region eu-west-1
E2E_BASE_URL=https://preview-hq5u--giveback-yearbook.amplify.app make test-e2e
```

## Variables

| Name           | Scope                     | Purpose                                                                                                                                                                             |
| -------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SITE_URL`     | all                       | Absolute origin for metadata and images. Set per environment: `aws amplifygen3 var set SITE_URL https://… --env <env>`                                                              |
| `GITHUB_TOKEN` | runtime, secret, optional | Fine-grained token with **no repository access** (public data only) to raise GitHub's rate limit: `printf %s "$TOKEN" \| aws amplifygen3 var set GITHUB_TOKEN --secret --env <env>` |

`AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` are injected by Amplify on every deployment.

## Cost and free-plan limits

The app is built to stay on the free **Basic** plan (USD 0 per month). Overage is not available on Basic, so it never bills: when an allowance runs out, the affected part stops until the next month.

| Allowance (Basic, per month)             | What uses it here                                                    | If exceeded                           |
| ---------------------------------------- | -------------------------------------------------------------------- | ------------------------------------- |
| 5 vCPU-hours compute, including builds   | builds, profile and yearbook pages, image and import routes          | server rendering and builds pause     |
| 100 BCU-hours per backend                | database, auth and Data API; the backend sleeps after 5 idle minutes | backend pauses until `backend resume` |
| 1 GB per branch, 2 GB-months per account | database rows                                                        | backend pauses                        |
| 1 M CDN requests, 100 GB transfer        | page views and images                                                | site stops serving until next month   |

Not covered by the plan and billed by AWS at their own rates: CloudWatch Logs above the 5 GB free tier (logs are small here) and Route 53 if a custom domain is added. No S3, Bedrock or other paid service is connected.

Check usage: `make usage` (BCU-hours this month) and the [Amplify usage page](https://console.aws.amazon.com/amplifygen3/plan/usage).

## Keeping the backend awake

On Basic, a backend unused for 7 days is paused and requests don't wake it. The [keep-alive workflow](../.github/workflows/keep-alive.yml) calls `/api/health` every 12 hours (set the repository variable `HEALTH_URLS` to the environment URLs, space-separated). Each call wakes the backend for about 5 minutes, roughly 10 BCU-hours a month.

If it is paused anyway:

```bash
aws amplifygen3 backend resume --app giveback-yearbook --profile webs --region eu-west-1
aws amplifygen3 app get --app giveback-yearbook --profile webs --region eu-west-1   # wait for READY
```

The demo profile (`/u/demo`) and the sandbox (`/try`) don't depend on the database, so they keep working while the backend is paused.

## Tags

Amplify Gen 3 apps don't accept tags through the tagging API yet (`Unrecognized service or resource type for tagging`). The two environment IAM roles are tagged with `environment`, `project`, `iac`, `repository`, `type` and `version`.
