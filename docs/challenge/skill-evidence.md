# Evidence: AWS Amplify skill in the AWS Agent Toolkit

The competition requires proof that the Amplify skill was installed in the AWS Agent Toolkit and used to build the app.

## Installed skill

```text
$ aws agent-toolkit get-skill-metadata --skill-name aws-amplify --region us-east-1
{
    "name": "aws-amplify",
    "skillVersion": "v3",
    "categories": ["aws-core"],
    ...
}
```

Installed locally for the coding agent (Kiro) at `~/.kiro/skills/aws-amplify` (`SKILL.md` + `references/`). Install command: `aws agent-toolkit add-skill --skill-name aws-amplify`.

## How the skill drove the build (2026-12-14)

The agent read the skill's references before each step and followed its rules (local stack first, RLS in every migration, `preview` before `production`, no `--force`).

| Step                           | Command (from the skill)                                           | Skill reference used                                                                     | Result                                                            |
| ------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Pick generation                | detect `amplify.jsonc` → Gen 3                                     | `SKILL.md` "Gen 3 or Gen 2"                                                              | Gen 3 only, no `ampx`                                             |
| Add backend to the Next.js app | `aws amplifygen3 local backend add`                                | `backend-local-setup.md`                                                                 | client SDK installed, `backend` block active                      |
| Local stack                    | `aws amplifygen3 local run`                                        | `backend-local-run.md`                                                                   | PostgreSQL 17, auth, Data API in Docker; migrations applied       |
| Schema                         | `aws amplifygen3 local migration create --description …` + `apply` | `backend-migrations-create.md`, `backend-auth-grants-rls.md`, `backend-auth-policies.md` | 3 migrations, RLS + grants + policies per table                   |
| RLS audit                      | `aws amplifygen3 local db lint --level error`                      | `backend-auth-grants-rls.md`                                                             | no errors                                                         |
| Policy tests                   | two users + anon through the Data API                              | `backend-auth-policies.md` "Testing policies"                                            | `tests/integration/rls.test.ts`, 7/7                              |
| Sign-in in Next.js             | browser `createClient`, `createServerAuth`, `createServerAdmin`    | `backend-page-with-login.md`, `backend-sdk-auth.md`, `backend-sdk-admin.md`              | cookie session readable by route handlers                         |
| Region check                   | `aws amplifygen3 app list --region eu-south-2`                     | `getting-started.md`                                                                     | "Amplify is not available in the eu-south-2 Region" → `eu-west-1` |
| First deploy                   | `aws amplifygen3 deploy` (preview)                                 | `deployment-deploy.md`, `backend-deploy.md`                                              | app + IAM roles created, 2 migrations applied, deployed in 1m 05s |
| Deployed lint                  | `aws amplifygen3 db lint --env preview`                            | `backend-auth-grants-rls.md`                                                             | no RLS errors; FK index warnings fixed in a new migration         |
| Variables                      | `aws amplifygen3 var set SITE_URL … --env preview`                 | `core-var.md`                                                                            | set                                                               |
| Usage                          | `aws amplifygen3 app get`                                          | `backend-environments.md`                                                                | BCU-hours this month: 0.00                                        |

## Screenshots to add before submitting

- [ ] Terminal with `aws agent-toolkit get-skill-metadata --skill-name aws-amplify`.
- [ ] Kiro session showing the agent loading `aws-amplify` references.
- [ ] Amplify console: app `giveback-yearbook`, environments and backend.
