#!/bin/bash
# Builds the website and publishes dist/ as the gh-pages branch, which GitHub Pages serves.
set -euo pipefail; cd "$(dirname "$0")"
[ -z "$(git status --porcelain)" ] || { echo "Commit your changes first."; exit 1; }
./build.sh
export GIT_INDEX_FILE="$(git rev-parse --absolute-git-dir)/pages-index"; trap 'rm -f "$GIT_INDEX_FILE"' EXIT; rm -f "$GIT_INDEX_FILE"
git --work-tree=dist add -A -f .
git fetch -q origin gh-pages 2>/dev/null && parent="-p FETCH_HEAD" || parent=""
commit=$(git commit-tree "$(git write-tree)" $parent -m "Publish $(git rev-parse --short HEAD)")
git push origin "$commit:refs/heads/gh-pages"
