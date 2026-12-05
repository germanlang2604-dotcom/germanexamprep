#!/usr/bin/env bash
# sha256 of every file of the built site except the app under /app/.
#   scripts/site-manifest.sh dist > manifest.txt
set -euo pipefail
cd "${1:?usage: site-manifest.sh <dist dir>}"
find . -type f -not -path './app/*' -print0 | LC_ALL=C sort -z | xargs -0 sha256sum
