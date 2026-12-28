#!/usr/bin/env bash
# Deploys infra/scheduler.yaml. Usage: infra/deploy-scheduler.sh <test|prod> <base-url>
# The secret is read from the LINK_CHECK_SECRET environment variable (generate one with: openssl rand -hex 32).
set -euo pipefail

ENVIRONMENT="${1:?usage: deploy-scheduler.sh <test|prod> <base-url>}"
BASE_URL="${2:?usage: deploy-scheduler.sh <test|prod> <base-url>}"
: "${LINK_CHECK_SECRET:?set LINK_CHECK_SECRET (openssl rand -hex 32), the same value as the Amplify variable}"

aws cloudformation deploy \
  --profile webs --region eu-west-1 \
  --stack-name "giveback-atlas-${ENVIRONMENT}-scheduler" \
  --template-file "$(dirname "$0")/scheduler.yaml" \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides "Environment=${ENVIRONMENT}" "BaseUrl=${BASE_URL}" "CronSecret=${LINK_CHECK_SECRET}" \
  --tags project=giveback-atlas "environment=${ENVIRONMENT}" iac=cloudformation type=scheduler version=1.0.0 repository=giveback-atlas
