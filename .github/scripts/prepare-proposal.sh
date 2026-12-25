#!/usr/bin/env bash
# Decides whether the bot may touch its pull request, and puts the proposed files in the working tree.
# Needs STREAM, BRANCH, CHECKED_SHA, VALID, GH_TOKEN. Writes go=true|false and paths to GITHUB_OUTPUT.
set -euo pipefail
RESULTS="${RESULTS:-$RUNNER_TEMP/run}" # what the read job packed

say() { echo "$1"; echo "$1" >> "$GITHUB_STEP_SUMMARY"; }
stop() { say "$1"; echo "go=false" >> "$GITHUB_OUTPUT"; exit 0; }

[ "$VALID" = true ] || stop "The proposal is not valid, so the pull request was left as it is."

# A volunteer merged something while the pages were being read: this proposal was made from older files.
git fetch -q --depth=1 origin "$CHECKED_SHA"
git diff --quiet "$CHECKED_SHA" HEAD -- src/content data/reviewed ||
  stop "The content on main changed during this run. The pull request was left as it is; run this workflow again."

# Once a person has edited the open pull request, their work is never replaced.
export BOT_EMAIL="41898282+github-actions[bot]@users.noreply.github.com"
edited=$(gh pr list --repo "$GITHUB_REPOSITORY" --head "$BRANCH" --state open --json isCrossRepository,commits \
  --jq '[.[] | select(.isCrossRepository | not) | .commits[].authors[].email | select(. != env.BOT_EMAIL)] | length')
[ "$edited" = 0 ] ||
  stop "Someone has edited the open pull request on $BRANCH, so the bot left it alone. Merge or close it, then run this workflow again."

# Each stream may only bring what it is there to propose.
case "$STREAM" in
  finder) dirs=(src/content/facts) ;;
  *) dirs=(src/content/programs src/content/policy src/content/updates data/reviewed) ;;
esac
paths=()
for dir in "${dirs[@]}"; do
  if [ -d "$RESULTS/files/$dir" ]; then
    mkdir -p "$dir"
    find "$RESULTS/files/$dir" -maxdepth 1 -type f -name '*.json' -exec cp {} "$dir/" \;
    paths+=("$dir")
  fi
done
# With nothing to propose, the action closes a pull request that is no longer needed.
[ ${#paths[@]} -gt 0 ] || paths=(src/content)
[ -f "$RESULTS/pr-body.md" ] || echo "Nothing is waiting for review." > "$RESULTS/pr-body.md"

{
  echo "go=true"
  echo "paths<<END_OF_PATHS"
  printf '%s\n' "${paths[@]}"
  echo "END_OF_PATHS"
} >> "$GITHUB_OUTPUT"
