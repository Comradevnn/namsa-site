#!/usr/bin/env bash
# Keeps one open issue per title, and only ever touches issues the bot opened itself.
#   issue.sh "<title>" <body file>        opens it, or replaces its text
#   issue.sh "<title>" --add <body file>  opens it, or adds the text as a comment, so that nothing unread is lost
#   issue.sh "<title>" --close "<why>"    closes it if it is open
# Needs GH_TOKEN with issues: write.
set -euo pipefail

export TITLE="$1"
number=$(gh api --paginate "repos/$GITHUB_REPOSITORY/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100" \
  --jq '.[] | select(.pull_request == null and .title == env.TITLE) | .number' | head -n 1)

if [ "$2" = --close ]; then
  if [ -n "$number" ]; then gh issue close "$number" --repo "$GITHUB_REPOSITORY" --comment "$3"; fi
  exit 0
fi

add=
if [ "$2" = --add ]; then add=yes; shift; fi

# GitHub refuses a body over 65,536 characters: keep whole lines up to a safe size.
body=$(mktemp)
awk '{ size += length($0) + 1; if (size > 60000) exit; print }' "$2" > "$body"
if [ -n "$number" ] && [ -n "$add" ]; then
  gh issue comment "$number" --repo "$GITHUB_REPOSITORY" --body-file "$body"
elif [ -n "$number" ]; then
  gh issue edit "$number" --repo "$GITHUB_REPOSITORY" --body-file "$body"
else
  gh issue create --repo "$GITHUB_REPOSITORY" --title "$TITLE" --body-file "$body"
fi
