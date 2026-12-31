#!/usr/bin/env bash
set -euo pipefail

root="${1:?Usage: create-backup-checksums.sh DIRECTORY}"
if [[ ! -d "$root" ]]; then
  echo "::error::Backup checksum root is not a directory."
  exit 1
fi

(
  cd "$root"
  find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 -r sha256sum > SHA256SUMS
  if grep -q 'SHA256SUMS$' SHA256SUMS; then
    echo "::error::Checksum manifest must not include itself."
    exit 1
  fi
  if [[ ! -s SHA256SUMS ]]; then
    echo "::error::Refusing to create an empty backup checksum manifest."
    exit 1
  fi
)
