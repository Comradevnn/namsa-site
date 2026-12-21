#!/usr/bin/env bash
# Commits the bot's memory to main: data/state/checks.json, data/state/runs.json and the weekly digests,
# and nothing else. This commit is also what makes the host rebuild the site.
# Needs STREAM.
set -euo pipefail
RESULTS="${RESULTS:-$RUNNER_TEMP/run}" # what the read job packed

mkdir -p data/state digests
cp "$RESULTS/state/checks.json" "$RESULTS/state/runs.json" data/state/
if [ -d "$RESULTS/digests" ]; then find "$RESULTS/digests" -maxdepth 1 -type f -name '*.md' -exec cp {} digests/ \;; fi

git add data/state/checks.json data/state/runs.json
if [ -n "$(ls digests)" ]; then git add digests/*.md; fi
if git diff --cached --quiet; then echo "No state to commit."; exit 0; fi

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git commit -qm "Update check state ($STREAM)"

# Someone may have merged while the pages were being read.
for _ in 1 2 3; do
  if git push -q origin HEAD:main; then exit 0; fi
  git pull -q --rebase origin main
done
echo "::error::main kept changing; the state was not saved."
exit 1
