#!/usr/bin/env bash
# Proves the Astro site is unchanged: builds <base> (default origin/main) in a
# temporary worktree and the working tree, then compares every file outside
# /app/. Exits 1 if any file other than those in ALLOW (space-separated
# paths, e.g. ALLOW="./robots.txt") was added, removed or changed.
#   ALLOW="./robots.txt" scripts/compare-site.sh [base-ref]
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
base="${1:-origin/main}"
tmp="$(mktemp -d)"
trap 'git -C "$root" worktree remove --force "$tmp/base" >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT

git -C "$root" worktree add --detach "$tmp/base" "$base" >/dev/null
(cd "$tmp/base" && npm ci --silent && npm run build --silent >/dev/null)
(cd "$root" && npm run build --silent >/dev/null)

"$root/scripts/site-manifest.sh" "$tmp/base/dist" > "$tmp/before.txt"
"$root/scripts/site-manifest.sh" "$root/dist" > "$tmp/after.txt"
echo "base ($base): $(wc -l < "$tmp/before.txt") files, $(grep -c '/index.html$' "$tmp/before.txt") pages"
echo "this tree:    $(wc -l < "$tmp/after.txt") files, $(grep -c '/index.html$' "$tmp/after.txt") pages"
if diff "$tmp/before.txt" "$tmp/after.txt" > "$tmp/diff.txt"; then
  echo "identical"
else
  echo "differences (sha256  path):"; cat "$tmp/diff.txt"
  changed="$(grep -E '^[<>]' "$tmp/diff.txt" | awk '{print $3}' | sort -u | tr '\n' ' ')"
  echo "changed files: $changed"
  for f in $changed; do
    case " ${ALLOW:-} " in *" $f "*) ;; *) echo "UNEXPECTED change: $f" >&2; exit 1 ;; esac
  done
  echo "all changes are in ALLOW (${ALLOW:-})"
fi
