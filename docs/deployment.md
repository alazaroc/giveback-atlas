# Deployment and operations

The app runs on AWS Amplify Gen 3, account profile `webs`, region `eu-west-1` (Amplify Gen 3 is not available in `eu-south-2`).

Environments use the same names as the other repos (`test` / `prod`); in Amplify they are `preview` and `production`. Each has its own database, users and URL, and both are included in the free Basic plan (up to 2 environments per app).

| Repo name | Amplify environment | URL                                                                                                | Deployed by                              |
| --------- | ------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `test`    | `preview`           | [preview-hq5u--giveback-yearbook.amplify.app](https://preview-hq5u--giveback-yearbook.amplify.app) | push to `develop`, or `make deploy-test` |
| `prod`    | `production`        | [giveback-yearbook.amplify.app](https://giveback-yearbook.amplify.app)                             | push to `main`, or `make deploy-prod`    |

## Deploy from your PC

```bash
make deploy-test   # validate, local build, then aws amplifygen3 deploy --env preview
make deploy-prod   # same for production; asks for confirmation first
```

A deploy uploads the working tree (minus `.gitignore` paths), applies pending migrations, then Amplify builds and publishes it. Check the result:

```bash
curl -s https://giveback-yearbook.amplify.app/api/health      # {"ok":true,"backend":"ok"}
make lint-db ENV=prod
E2E_BASE_URL=https://preview-hq5u--giveback-yearbook.amplify.app make test-e2e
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

GitHub repository variables: `AWS_ROLE_FOR_GITHUB_DEPLOYMENTS` (role ARN) and `HEALTH_URLS` (keep-alive). GitHub environments: `test` and `prod`.

## Google sign-in

`test` offers "Continue with Google"; `prod` gets it once its callback URL is in the Google client (then add the `socialProviders` block to `env.production` in `amplify.jsonc` and deploy). The local stack offers email only, so it needs no secret. It reuses the Google OAuth client of the shared PlayingAWS user pool:

- The client ID is public and lives in `amplify.jsonc` (`env.<env>.backend.auth.socialProviders.google`).
- The client secret is a BACKEND secret per environment, copied from SSM without printing it:

  ```bash
  aws ssm get-parameter --name /playingaws-auth/prod/google-client-secret --with-decryption \
    --query Parameter.Value --output text --profile webs --region eu-south-2 \
    | aws amplifygen3 var set GOOGLE_CLIENT_SECRET --secret --scope BACKEND --env <env> --profile webs --region eu-west-1
  ```

- The Google client must list each backend's callback as an authorized redirect URI:
  - `https://giveback-yearbook.backend.amplify.app/auth/callback/google` (prod)
  - `https://source-upload-f7beff--giveback-yearbook.backend.amplify.app/auth/callback/google` (test)

## Variables

| Name                   | Scope                     | Purpose                                                                                                                                                                             |
| ---------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SITE_URL`             | all                       | Absolute origin for metadata and images: `aws amplifygen3 var set SITE_URL https://… --env <env>`                                                                                   |
| `GOOGLE_CLIENT_SECRET` | backend, secret           | Google sign-in (see above)                                                                                                                                                          |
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

Not covered by the plan and billed by AWS at their own rates: CloudWatch Logs above the 5 GB free tier (logs are small here) and Route 53 if a custom domain is added. No S3, Bedrock or other paid service is connected.

Check usage: `make usage` (BCU-hours this month) and the [Amplify usage page](https://console.aws.amazon.com/amplifygen3/plan/usage).

## Keeping the backend awake

On Basic, a backend unused for 7 days is paused and requests don't wake it. The [keep-alive workflow](../.github/workflows/keep-alive.yml) calls `/api/health` once a day (repository variable `HEALTH_URLS`: the environment URLs separated by spaces). Daily leaves a six-day margin if a run fails. Each call wakes the backend for about 5 minutes: roughly 2.5 BCU-hours a month per environment, out of 100. GitHub disables scheduled workflows in a repository with no activity for 60 days, so re-enable it after a long quiet period.

If it is paused anyway:

```bash
aws amplifygen3 backend resume --app giveback-yearbook --profile webs --region eu-west-1
aws amplifygen3 app get --app giveback-yearbook --profile webs --region eu-west-1   # wait for READY
```

The demo profile (`/u/demo`) and the sandbox (`/try`) don't depend on the database, so they keep working while the backend is paused.

## Tags

Amplify Gen 3 apps don't accept tags through the tagging API yet (`Unrecognized service or resource type for tagging`). The two environment IAM roles are tagged with `environment`, `project`, `iac`, `repository`, `type` and `version`.
