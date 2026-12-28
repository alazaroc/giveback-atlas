# ─────────────────────────────────────────────────────────────────────────────
# Giveback Atlas — Makefile
# Wrappers over npm scripts and the Amplify Gen 3 CLI (aws amplifygen3).
# Environments follow the standard of the other repos: ENV=test (Amplify "preview") | ENV=prod (Amplify "production").
# Overridable: make deploy ENV=prod PROFILE=webs REGION=eu-west-1
# ─────────────────────────────────────────────────────────────────────────────
PROJECT := giveback-atlas
PROFILE ?= webs
REGION  ?= eu-west-1
ENV     ?= test
AMPLIFY := aws --profile $(PROFILE) --region $(REGION) amplifygen3
AMPLIFY_ENV = $(if $(filter prod production,$(ENV)),production,preview)

.DEFAULT_GOAL := help
.PHONY: help install dev build test test-integration test-e2e lint lint-fix fix format quality-check validate \
        deploy deploy-test deploy-prod e2e migration lint-db usage funnel release clean

# release (empty BUMP → interactive; BUMP=patch|minor|major → non-interactive)
BUMP ?=

## help: show this help
help:
	@echo "Giveback Atlas — available commands:"
	@echo ""
	@grep -E '^## ' $(MAKEFILE_LIST) | sed -E 's/^## /  /'

# ── Development ──────────────────────────────────────────────────────────────
## install: install dependencies
install:
	npm ci

## dev: start the local Amplify backend (Docker) and the Next.js dev server
dev:
	aws amplifygen3 local run

## build: production build (the same build Amplify runs)
build:
	npm run build

## migration: create a new migration file (Usage: make migration DESC="add something")
migration:
	aws amplifygen3 local migration create --description "$(DESC)"

# ── Quality ──────────────────────────────────────────────────────────────────
## test: unit tests
test:
	npm test

## test-integration: RLS authorization matrix against the local backend (needs make dev)
test-integration:
	npm run test:integration

## test-e2e: Playwright end-to-end tests (needs make dev; E2E_BASE_URL=... for a deployed environment)
test-e2e:
	npm run test:e2e

## lint: run the linter
lint:
	npm run lint

## lint-fix: fix autofixable lint problems
lint-fix:
	npm run lint:fix

## fix: lint:fix + format
fix:
	npm run fix

## format: format the code with Prettier
format:
	npm run format

## quality-check: lint + typecheck + format check (no tests)
quality-check:
	npm run quality:check

## validate: quality-check + unit tests
validate:
	npm run validate

## lint-db: row level security and schema lint (ENV=local | test | prod)
lint-db:
	@if [ "$(ENV)" = "local" ]; then aws amplifygen3 local db lint --level error; else $(AMPLIFY) db lint --env $(AMPLIFY_ENV); fi

# ── Deployment ───────────────────────────────────────────────────────────────
## deploy: validate, build locally, deploy the infrastructure around the app (infra/deploy.sh), then the app (ENV=test → preview by default; ENV=prod asks first)
deploy: validate build
	@if [ "$(AMPLIFY_ENV)" = "production" ]; then \
	  printf "Deploy to PRODUCTION (the public URL)? [y/N] "; read ok; [ "$$ok" = "y" ] || exit 1; \
	fi
	PROFILE=$(PROFILE) REGION=$(REGION) infra/deploy.sh $(if $(filter prod production,$(ENV)),prod,test)
	$(AMPLIFY) deploy --env $(AMPLIFY_ENV)

## deploy-test: deploy to the test environment (Amplify preview), then run the E2E suite against it
deploy-test:
	$(MAKE) deploy ENV=test
	$(MAKE) e2e

## e2e: Playwright (desktop + mobile) against the deployed test environment. Override with E2E_URL=https://...
e2e:
	@url="$${E2E_URL:-$$($(AMPLIFY) app get --app $(PROJECT) --output json | python3 -c 'import json,sys; print(next(e["url"] for e in json.load(sys.stdin)["Environments"] if e["name"]=="preview"))')}"; \
	echo "E2E against $$url"; E2E_BASE_URL="$$url" npx playwright test

## deploy-prod: deploy to production (asks for confirmation). Runs the E2E suite against test (preview) first
deploy-prod: e2e
	$(MAKE) deploy ENV=prod

## usage: show backend compute and storage used this month (free-plan limits)
usage:
	$(AMPLIFY) app get --app $(PROJECT)

## funnel: anonymous funnel, distinct browsers per step, last 30 days (ENV=test | prod)
funnel:
	$(AMPLIFY) db query --env $(AMPLIFY_ENV) --file scripts/funnel.sql

# ── Release ──────────────────────────────────────────────────────────────────
## release: validate + bump version + commit + tag + push + GitHub Release draft (notes from commit messages)
release:
	@git diff --quiet && git diff --cached --quiet || \
	  (echo "❌ Uncommitted changes. Commit or stash before releasing." && exit 1)
	@BUMP="$(BUMP)"; \
	if [ -z "$$BUMP" ]; then \
	  printf "Version bump: 1) major  2) minor [default]  3) patch: "; read OPT; \
	  case "$$OPT" in 1) BUMP=major ;; 3) BUMP=patch ;; *) BUMP=minor ;; esac; \
	fi; \
	npm run validate && npm version $$BUMP -m "Release v%s" && \
	TAG="v$$(node -p "require('./package.json').version")" && \
	git push origin HEAD --follow-tags && \
	PREV=$$(git describe --tags --abbrev=0 "$$TAG^" 2>/dev/null || true); \
	if [ -n "$$PREV" ]; then RANGE="$$PREV..$$TAG"; else RANGE="$$TAG"; fi; \
	NOTES=$$(git log --no-merges --pretty='- %s' $$RANGE | grep -vE '^- Release v'); \
	BODY="## What's Changed"$$'\n\n'"$$NOTES"; \
	if [ -n "$$PREV" ]; then BODY="$$BODY"$$'\n\n'"**Full Changelog**: https://github.com/alazaroc/$(PROJECT)/compare/$$PREV...$$TAG"; fi; \
	gh release create "$$TAG" --title "$$TAG" --notes "$$BODY" --draft

## clean: remove build output and test reports
clean:
	rm -rf .next .amplify test-results playwright-report coverage
