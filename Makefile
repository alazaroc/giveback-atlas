# ─────────────────────────────────────────────────────────────────────────────
# Giveback Yearbook — Makefile
# Wrappers over npm scripts and the Amplify Gen 3 CLI (aws amplifygen3).
# Overridable: make deploy ENV=production PROFILE=webs REGION=eu-west-1
# ─────────────────────────────────────────────────────────────────────────────
PROJECT := giveback-yearbook
PROFILE ?= webs
REGION  ?= eu-west-1
ENV     ?= preview
AMPLIFY := aws amplifygen3 --profile $(PROFILE) --region $(REGION)

.DEFAULT_GOAL := help
.PHONY: help install dev build test test-integration test-e2e lint lint-fix fix format quality-check validate \
        deploy migration lint-db usage release clean

# release (empty BUMP → interactive; BUMP=patch|minor|major → non-interactive)
BUMP ?=

## help: show this help
help:
	@echo "Giveback Yearbook — available commands:"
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

## lint-db: row level security and schema lint (local backend; ENV=preview for a deployed one)
lint-db:
	@if [ "$(ENV)" = "local" ]; then aws amplifygen3 local db lint --level error; else $(AMPLIFY) db lint --env $(ENV); fi

# ── Deployment ───────────────────────────────────────────────────────────────
## deploy: validate, build locally, then deploy to Amplify (ENV=preview by default; production asks first)
deploy: validate build
	@if [ "$(ENV)" = "production" ]; then \
	  printf "Deploy to PRODUCTION (the URL judges use)? [y/N] "; read ok; [ "$$ok" = "y" ] || exit 1; \
	fi
	$(AMPLIFY) deploy --env $(ENV)

## usage: show backend compute and storage used this month (free-plan limits)
usage:
	$(AMPLIFY) app get --app $(PROJECT)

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
