#!/usr/bin/env bash
# Installs the latest AWS CLI v2 (runner images can ship one without `aws amplifygen3`).
# Runs outside the checkout so the archive is never uploaded by `aws amplifygen3 deploy`.
set -euo pipefail
cd "${RUNNER_TEMP:-/tmp}"
curl -sSfo awscliv2.zip https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip
unzip -q -o awscliv2.zip
sudo ./aws/install --update
aws --version
aws amplifygen3 help > /dev/null
