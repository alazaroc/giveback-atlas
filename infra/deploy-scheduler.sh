#!/usr/bin/env bash
# Deploys infra/scheduler.yaml for one environment, after the app. Run by `make deploy` and by the pipeline.
# Usage: infra/deploy-scheduler.sh <test|prod>   (PROFILE and REGION are optional; CI uses its OIDC role)
set -euo pipefail

ENVIRONMENT="${1:?usage: deploy-scheduler.sh <test|prod>}"
REGION="${REGION:-eu-west-1}"
AWS=(aws --region "$REGION")
[[ -n "${PROFILE:-}" ]] && AWS+=(--profile "$PROFILE")
AMPLIFY_ENV=$([[ "$ENVIRONMENT" == "prod" ]] && echo production || echo preview)

BASE_URL=$("${AWS[@]}" amplifygen3 app get --app giveback-atlas --output json |
  python3 -c "import json,sys; e=sys.argv[1]; print(next(x['url'] for x in json.load(sys.stdin)['Environments'] if x['name']==e).rstrip('/'))" "$AMPLIFY_ENV")
VERSION=$(python3 -c "import json; print(json.load(open('package.json'))['version'])")
echo "Scheduler for $ENVIRONMENT → $BASE_URL/api/links/check"

"${AWS[@]}" cloudformation deploy \
  --stack-name "giveback-atlas-${ENVIRONMENT}-scheduler" \
  --template-file "$(dirname "$0")/scheduler.yaml" \
  --capabilities CAPABILITY_NAMED_IAM \
  --no-fail-on-empty-changeset \
  --parameter-overrides "Environment=${ENVIRONMENT}" "BaseUrl=${BASE_URL}" \
  --tags project=giveback-atlas "environment=${ENVIRONMENT}" iac=cloudformation type=scheduler "version=${VERSION}" repository=giveback-atlas
