#!/usr/bin/env bash
# Puts the built Flutter app into the built Astro site at /app/.
#   scripts/app-assemble.sh app/build/web dist
# - refuses to run if the site already has an /app/ folder (Astro must never
#   produce one),
# - drops debug symbol files the browser never loads,
# - copies index.html into a folder for each route in app/web-routes.txt so
#   GitHub Pages (no rewrites) serves the app on a reload or an email link.
set -euo pipefail
src="${1:?usage: app-assemble.sh <flutter build/web> <dist>}"
dist="${2:?usage: app-assemble.sh <flutter build/web> <dist>}"
routes="$(cd "$(dirname "$0")/.." && pwd)/app/web-routes.txt"
out="$dist/app"

test -f "$src/index.html" || { echo "no $src/index.html" >&2; exit 1; }
grep -q '<base href="/app/">' "$src/index.html" || { echo "app was not built with --base-href /app/" >&2; exit 1; }
test -d "$dist" || { echo "no $dist: build the site first" >&2; exit 1; }
test ! -e "$out" || { echo "$out already exists: the Astro build must not create /app/" >&2; exit 1; }

cp -R "$src" "$out"
find "$out" -name '*.symbols' -delete

n=0
while IFS= read -r route; do
  route="${route%%#*}"; route="${route//[[:space:]]/}"
  if [ -z "$route" ] || [ "$route" = "/" ]; then continue; fi
  dir="$out$route"
  test ! -e "$dir/index.html" || { echo "refusing to overwrite $dir/index.html" >&2; exit 1; }
  mkdir -p "$dir"
  cp "$out/index.html" "$dir/index.html"
  n=$((n + 1))
done < "$routes"
echo "app-assemble: $(find "$out" -type f | wc -l) files, $(du -sh "$out" | cut -f1), index.html copied to $n route folders"
