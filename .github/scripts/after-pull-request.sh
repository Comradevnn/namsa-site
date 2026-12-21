#!/usr/bin/env bash
# GitHub refuses pull requests from Actions until a repository setting allows them. The branch is there by
# then, so an issue with a link to open the pull request by hand takes its place.
# Needs OUTCOME, PR_URL, BRANCH, TITLE, GH_TOKEN.
set -euo pipefail
RESULTS="${RESULTS:-$RUNNER_TEMP/run}" # what the read job packed

if [ "$OUTCOME" = success ]; then
  echo "${PR_URL:+Pull request: $PR_URL}" >> "$GITHUB_STEP_SUMMARY"
  bash .github/scripts/issue.sh "$TITLE" --close "${PR_URL:-Nothing is waiting for review now.}"
  exit 0
fi

if ! git ls-remote --exit-code --heads origin "$BRANCH" > /dev/null; then
  echo "::error::The pull request failed and the branch $BRANCH was not pushed."
  exit 1
fi
url="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/compare/main...$BRANCH?expand=1"
{
  echo "The bot has changes to review, but it could not open the pull request itself."
  echo
  echo "**[Open the pull request]($url)**, then review it there. Don't edit the branch before the pull request is open."
  echo
  echo "To let the bot open it next time: Settings → Actions → General → \"Allow GitHub Actions to create and approve pull requests\"."
  echo
  cat "$RESULTS/pr-body.md"
} > "$RESULTS/issue.md"
echo "Review here: $url" >> "$GITHUB_STEP_SUMMARY"
bash .github/scripts/issue.sh "$TITLE" "$RESULTS/issue.md"
