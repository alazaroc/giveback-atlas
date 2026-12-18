#!/usr/bin/env bash
# One private S3 bucket for every user's profile photo, connected to both Amplify environments.
# Idempotent: safe to run again. Usage: scripts/setup-avatar-bucket.sh [profile] [region]
set -euo pipefail
PROFILE="${1:-webs}"
REGION="${2:-eu-west-1}"
ACCOUNT="$(aws sts get-caller-identity --profile "$PROFILE" --query Account --output text)"
BUCKET="giveback-atlas-avatars-${ACCOUNT}"
S3=(aws --profile "$PROFILE" --region "$REGION")

if ! "${S3[@]}" s3api head-bucket --bucket "$BUCKET" 2>/dev/null; then
  "${S3[@]}" s3api create-bucket --bucket "$BUCKET" --create-bucket-configuration "LocationConstraint=$REGION"
fi
"${S3[@]}" s3api put-public-access-block --bucket "$BUCKET" \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
"${S3[@]}" s3api put-bucket-encryption --bucket "$BUCKET" \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
"${S3[@]}" s3api put-bucket-tagging --bucket "$BUCKET" \
  --tagging 'TagSet=[{Key=project,Value=giveback-atlas},{Key=type,Value=storage}]'

for env in preview production; do
  aws --profile "$PROFILE" --region "$REGION" amplifygen3 integration connect s3 --name giveback-atlas-avatars --id "$BUCKET" --env "$env" --app giveback-atlas
done
echo "Bucket $BUCKET connected. Redeploy each environment to pick up BUCKET_NAME and BUCKET_REGION."
