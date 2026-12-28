# Deployment and operations

The app runs on AWS Amplify Gen 3, account profile `webs`, region `eu-west-1` (Amplify Gen 3 is not available in `eu-south-2`).

Environments use the same names as the other repos (`test` / `prod`); in Amplify they are `preview` and `production`. Each has its own database, users and URL, and both are included in the free Basic plan (up to 2 environments per app).

| Repo name | Amplify environment | URL                                                                                          | Deployed by                              |
| --------- | ------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `test`    | `preview`           | [preview-hqxa--giveback-atlas.amplify.app](https://preview-hqxa--giveback-atlas.amplify.app) | push to `develop`, or `make deploy-test` |
| `prod`    | `production`        | [giveback-atlas.amplify.app](https://giveback-atlas.amplify.app)                             | push to `main`, or `make deploy-prod`    |

## Deploy from your PC

```bash
make deploy-test   # validate, local build, then aws amplifygen3 deploy --env preview
make deploy-prod   # same for production; asks for confirmation first
```

A deploy uploads the working tree (minus `.gitignore` paths), applies pending migrations, then Amplify builds and publishes it. Check the result:

```bash
curl -s https://giveback-atlas.amplify.app/api/health      # {"ok":true,"backend":"ok"}
make lint-db ENV=prod
E2E_BASE_URL=https://preview-hqxa--giveback-atlas.amplify.app make test-e2e
```

Run the full e2e suite only against `test`: it signs up and deletes a throwaway user. Against `prod`, run only `tests/e2e/public.spec.ts`.

## CI/CD (GitHub Actions)

[`pipeline.yml`](../.github/workflows/pipeline.yml) has the same jobs as the other repos: **Lint** and **Tests** on every push and pull request, **Build** on pull requests, **Deploy (test)** on `develop` and **Deploy (prod)** on `main` (or manually with `workflow_dispatch`). Docs-only pushes skip it.

The deploy jobs assume the shared role in `vars.AWS_ROLE_FOR_GITHUB_DEPLOYMENTS` (`gha-oidc-deploy-role-webs-account`, trusted for `repo:alazaroc/*`) and run `aws amplifygen3 deploy`. That role needs Amplify Gen 3 permissions limited to this app, in [`infra/github-deploy-policy.json`](../infra/github-deploy-policy.json):

```bash
aws iam put-role-policy --profile webs \
  --role-name gha-oidc-deploy-role-webs-account \
  --policy-name AmplifyGen3DeployGivebackYearbook \
  --policy-document file://infra/github-deploy-policy.json
```

GitHub repository variable: `AWS_ROLE_FOR_GITHUB_DEPLOYMENTS` (role ARN). GitHub environments: `test` and `prod`.

## Infrastructure around the app

Amplify owns hosting, the backend and the database (`amplify.jsonc`, `migrations/`). Everything else is CloudFormation in [`infra/`](../infra), applied by [`infra/deploy.sh`](../infra/deploy.sh) before each Amplify deploy, from `make deploy` and from both pipeline deploy jobs. It is idempotent:

| Step | What                                                                                                                | Scope           |
| ---- | ------------------------------------------------------------------------------------------------------------------- | --------------- |
| 1    | [`storage.yaml`](../infra/storage.yaml): S3 bucket for profile photos (imported into the stack the first time)      | shared          |
| 2    | Amplify integrations `giveback-atlas-avatars` (S3) and `giveback-atlas-nova` (Bedrock) connected to the environment | per environment |
| 3    | [`scheduler.yaml`](../infra/scheduler.yaml): EventBridge rule every 3 days                                          | per environment |

Integrations go before the Amplify deploy because a connection takes effect on the next deployment.

## Fill from a link (Amazon Bedrock integration)

`infra/deploy.sh` connects the `giveback-atlas-nova` integration to the environment on every deploy, pinned to the `eu.amazon.nova-2-lite-v1:0` inference profile. It supplies `BEDROCK_REGION` and `BEDROCK_MODEL_ID` after the next deploy and scopes the runtime to that one profile. Without them `/api/extract` answers 503 and the form only offers manual entry. Anonymous visitors (the `/try` sandbox) get 5 calls per 10 minutes per IP, signed-in users 20; repeated calls for the same page and name are served from the 15-minute cache.

## Link checks and keep-alive (Amazon EventBridge)

Amplify runs nothing on a schedule, so [`infra/scheduler.yaml`](../infra/scheduler.yaml) adds a small CloudFormation stack per environment: an EventBridge rule calls `POST /api/links/check` **every 3 days** through an API destination. [`infra/deploy.sh`](../infra/deploy.sh) deploys it (it reads the environment URL from `aws amplifygen3 app get`).

Each run re-checks the 60 least recently checked links and stores `ok` (2xx) or `broken` (404, 410, domain gone) in `contribution_urls`; anything else (bot walls, rate limits, server errors) leaves the link unknown. The route needs no secret: it works at most once every 60 hours whoever calls it, so an extra call costs one database read. That read is also the keep-alive: a Basic backend is paused after 7 idle days, and 3 days leaves room for one failed call. GitHub's scheduled workflows were not an option: GitHub switches them off after 60 days without repository activity, which would happen during judging.

Cost: EventBridge scheduled rules are free and API destinations cost USD 0.20 per million calls (about 10 a month here); the connection's Secrets Manager secret is included in that price. On the free plan each run uses a few seconds of compute.

## Google sign-in

Both environments offer "Continue with Google". The local stack offers email only, so it needs no secret. Giveback Atlas has its own Google OAuth client, stored in SSM Parameter Store (`eu-south-2`, profile `webs`) and copied into each environment as BACKEND variables:

The client ID is public and sits in `amplify.jsonc` as a literal (copy of `/giveback-atlas/prod/google-client-id`). Amplify does not resolve `${env:…}` in `clientId`: it would send that text to Google, which answers "The OAuth client was not found". Only the secret is a reference, stored as a BACKEND secret from SSM (`/giveback-atlas/prod/google-client-secret`, SecureString):

```bash
for env in preview production; do
  aws ssm get-parameter --name /giveback-atlas/prod/google-client-secret --with-decryption --query Parameter.Value --output text --profile webs --region eu-south-2 \
    | aws amplifygen3 var set GOOGLE_CLIENT_SECRET --secret --scope BACKEND --env $env --profile webs --region eu-west-1
done
```

Redeploy each environment afterwards. To check what a backend sends to Google, call `auth.signIn.social({ provider: "google", callbackURL })` and read `client_id` in the returned URL.

- The Google client must list each backend's callback as an authorized redirect URI:
  - `https://giveback-atlas.backend.amplify.app/auth/callback/google` (prod)
  - `https://source-upload-6cb92f--giveback-atlas.backend.amplify.app/auth/callback/google` (test)

## Variables

| Name                   | Scope                     | Purpose                                                                                                                                                                             |
| ---------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SITE_URL`             | all                       | Absolute origin for metadata and images: `aws amplifygen3 var set SITE_URL https://… --env <env>`                                                                                   |
| `GOOGLE_CLIENT_SECRET` | backend, secret           | Google sign-in (see above)                                                                                                                                                          |
| `LINK_CHECK_SECRET`    | runtime, secret           | Shared secret EventBridge sends in `x-cron-secret` to `/api/links/check` (see above); without it the route answers 401                                                              |
| `GITHUB_TOKEN`         | runtime, secret, optional | Fine-grained token with **no repository access** (public data only) to raise GitHub's rate limit: `printf %s "$TOKEN" \| aws amplifygen3 var set GITHUB_TOKEN --secret --env <env>` |

`AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` are injected by Amplify on every deployment.

## Cost and free-plan limits

The app is built to stay on the free **Basic** plan (USD 0 per month). Overage is not available on Basic, so it never bills: when an allowance runs out, the affected part stops until the next month.

| Allowance (Basic, per month)             | What uses it here                                                    | If exceeded                           |
| ---------------------------------------- | -------------------------------------------------------------------- | ------------------------------------- |
| 5 vCPU-hours compute, including builds   | builds, profile, yearbook, discover, image and import routes         | server rendering and builds pause     |
| 100 BCU-hours per backend                | database, auth and Data API; the backend sleeps after 5 idle minutes | backend pauses until `backend resume` |
| 1 GB per branch, 2 GB-months per account | database rows                                                        | backend pauses                        |
| 1 M CDN requests, 100 GB transfer        | page views and images                                                | site stops serving until next month   |

Not covered by the plan and billed by AWS at their own rates: CloudWatch Logs above the 5 GB free tier (logs are small here) and Route 53 if a custom domain is added. Also outside the plan: S3 storage for profile photos (a few MB), Amazon Bedrock for "Fill from a link" (Nova 2 Lite, about 1,800 input and 150 output tokens per call, billed per token) and the EventBridge API destination (USD 0.20 per million calls).

Check usage: `make usage` (BCU-hours this month) and the [Amplify usage page](https://console.aws.amazon.com/amplifygen3/plan/usage).

## Keeping the backend awake

On Basic, a backend unused for 7 days is paused and requests don't wake it. The EventBridge schedule above calls the app every 3 days, which keeps it awake.

If it is paused anyway:

```bash
aws amplifygen3 backend resume --app giveback-atlas --profile webs --region eu-west-1
aws amplifygen3 app get --app giveback-atlas --profile webs --region eu-west-1   # wait for READY
```

The demo profile (`/u/demo`) and the sandbox (`/try`) don't depend on the database, so they keep working while the backend is paused.

## Tags

Amplify Gen 3 apps don't accept tags through the tagging API yet (`Unrecognized service or resource type for tagging`). The two environment IAM roles are tagged with `environment`, `project`, `iac`, `repository`, `type` and `version`.

## Release gate (manual deploys)

`make deploy-test` validates, deploys to preview and runs the Playwright suite (desktop and Pixel 7) against it. `make deploy-prod` runs that suite against preview again before it asks to deploy production. Use `make e2e E2E_URL=https://…` to point it elsewhere. The suite creates and deletes its own test accounts.

## Profile photos

One private S3 bucket (`giveback-atlas-avatars-<account>`) holds every user's photo as `avatars/<user id>.webp`. It is defined in [`infra/storage.yaml`](../infra/storage.yaml) (stack `giveback-atlas-storage`: public access blocked, encryption on, kept if the stack is deleted), and `infra/deploy.sh` connects it to each environment through the Amplify S3 integration, which supplies `BUCKET_NAME` and `BUCKET_REGION`. The browser crops and shrinks the photo to a 256 px WebP; `PUT /api/avatar` checks and stores it, and `GET /api/avatar/<slug>` serves it only for published profiles. Account deletion removes the photo first.
