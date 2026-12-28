#!/usr/bin/env bash
# Everything around the Amplify app, for one environment. Idempotent; run by `make deploy` and the pipeline
# before `aws amplifygen3 deploy`, so connected integrations take effect in that same deployment.
#   1. infra/storage.yaml   shared S3 bucket for profile photos (imported into the stack the first time)
#   2. Amplify integrations S3 (photos) and Bedrock (Nova 2 Lite) connected to this environment
#   3. infra/scheduler.yaml EventBridge rule that calls /api/links/check every 3 days
# Usage: infra/deploy.sh <test|prod>   (PROFILE and REGION are optional; CI uses its OIDC role)
set -euo pipefail

ENVIRONMENT="${1:?usage: deploy.sh <test|prod>}"
REGION="${REGION:-eu-west-1}"
DIR="$(cd "$(dirname "$0")" && pwd)"
AWS=(aws --region "$REGION")
[[ -n "${PROFILE:-}" ]] && AWS+=(--profile "$PROFILE")
AMPLIFY_ENV=$([[ "$ENVIRONMENT" == "prod" ]] && echo production || echo preview)
ACCOUNT=$("${AWS[@]}" sts get-caller-identity --query Account --output text)
VERSION=$(python3 -c "import json; print(json.load(open('package.json'))['version'])")
TAGS=(project=giveback-atlas iac=cloudformation "version=${VERSION}" repository=giveback-atlas)

# ── 1. Shared storage ─────────────────────────────────────────────────────────
STORAGE_STACK=giveback-atlas-storage
BUCKET="giveback-atlas-avatars-${ACCOUNT}"
if ! "${AWS[@]}" cloudformation describe-stacks --stack-name "$STORAGE_STACK" >/dev/null 2>&1 &&
  "${AWS[@]}" s3api head-bucket --bucket "$BUCKET" >/dev/null 2>&1; then
  echo "Importing the existing bucket $BUCKET into $STORAGE_STACK"
  "${AWS[@]}" cloudformation create-change-set --stack-name "$STORAGE_STACK" --change-set-name import-bucket \
    --change-set-type IMPORT --template-body "file://$DIR/storage.yaml" \
    --resources-to-import "[{\"ResourceType\":\"AWS::S3::Bucket\",\"LogicalResourceId\":\"AvatarBucket\",\"ResourceIdentifier\":{\"BucketName\":\"$BUCKET\"}}]" >/dev/null
  "${AWS[@]}" cloudformation wait change-set-create-complete --stack-name "$STORAGE_STACK" --change-set-name import-bucket
  "${AWS[@]}" cloudformation execute-change-set --stack-name "$STORAGE_STACK" --change-set-name import-bucket
  "${AWS[@]}" cloudformation wait stack-import-complete --stack-name "$STORAGE_STACK"
fi
"${AWS[@]}" cloudformation deploy --stack-name "$STORAGE_STACK" --template-file "$DIR/storage.yaml" \
  --no-fail-on-empty-changeset --tags "${TAGS[@]}" environment=shared type=storage

# ── 2. Amplify integrations (connect is idempotent) ───────────────────────────
"${AWS[@]}" amplifygen3 integration connect s3 --name giveback-atlas-avatars --id "$BUCKET" \
  --app giveback-atlas --env "$AMPLIFY_ENV" >/dev/null
"${AWS[@]}" amplifygen3 integration connect bedrock --name giveback-atlas-nova \
  --arn "arn:aws:bedrock:${REGION}:${ACCOUNT}:inference-profile/eu.amazon.nova-2-lite-v1:0" \
  --app giveback-atlas --env "$AMPLIFY_ENV" >/dev/null
echo "Integrations connected to $AMPLIFY_ENV: giveback-atlas-avatars (S3), giveback-atlas-nova (Bedrock)"

# ── 3. Scheduler ──────────────────────────────────────────────────────────────
BASE_URL=$("${AWS[@]}" amplifygen3 app get --app giveback-atlas --output json |
  python3 -c "import json,sys; e=sys.argv[1]; print(next(x['url'] for x in json.load(sys.stdin)['Environments'] if x['name']==e).rstrip('/'))" "$AMPLIFY_ENV")
echo "Scheduler for $ENVIRONMENT → $BASE_URL/api/links/check"
"${AWS[@]}" cloudformation deploy --stack-name "giveback-atlas-${ENVIRONMENT}-scheduler" \
  --template-file "$DIR/scheduler.yaml" --capabilities CAPABILITY_NAMED_IAM --no-fail-on-empty-changeset \
  --parameter-overrides "Environment=${ENVIRONMENT}" "BaseUrl=${BASE_URL}" \
  --tags "${TAGS[@]}" "environment=${ENVIRONMENT}" type=scheduler
