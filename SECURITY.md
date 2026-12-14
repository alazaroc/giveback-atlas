# Security Policy

## Reporting a vulnerability

If you discover a security vulnerability, please report it privately — **do not open a public issue**.

Use GitHub's [private vulnerability reporting](https://github.com/alazaroc/giveback-yearbook/security/advisories/new) (Security → Report a vulnerability), or contact the maintainer directly.

Please include:

- A description of the issue and its impact.
- Steps to reproduce or a proof of concept.
- Affected component (web app, importer, database policy, image renderer).

You can expect an initial response within a few days. Once the issue is confirmed and fixed, coordinated disclosure is welcome.

## Scope

This is a personal open-source project. There is no bug-bounty program, but responsibly reported issues are genuinely appreciated and will be credited if you'd like.

## Good to know

- Who can read or write each row is enforced by PostgreSQL row level security, not by the web app. See [docs/architecture/overview.md](docs/architecture/overview.md#security).
- Importers fetch only public `https` URLs through an SSRF-protected fetcher (no private, loopback or metadata addresses, every redirect re-checked).
- Secrets (Google client secret, optional GitHub token) are Amplify backend secrets, never in the repository. The Google client ID in `amplify.jsonc` is public by design.
- Pre-commit runs `git secrets` and lint-staged; pre-push runs the full validation against the pushed commit.
