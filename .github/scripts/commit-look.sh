#!/usr/bin/env bash
# Commits the memory of the weekly look to main: data/state/look/pages.json and data/state/look/sites/*.json, and
# nothing else from the results. They come from a job that read web pages, so only plain JSON files under those names pass.
set -euo pipefail
RESULTS="${RESULTS:-$RUNNER_TEMP/look}" # what the look job packed

from="$RESULTS/memory"
to=data/state/look
files=()
for file in "$from/pages.json" "$from"/sites/*.json; do
  if [[ "${file#"$from/"}" =~ ^(pages|sites/[a-z0-9-]+)\.json$ ]] && [ -f "$file" ] && [ ! -L "$file" ]; then files+=("$file"); else echo "Left out: not a memory file."; fi
done
# Half a file would make the next look start afresh there, so all of them have to be whole.
node -e 'for (const f of process.argv.slice(1)) if (!/^\{/.test(JSON.stringify(JSON.parse(require("fs").readFileSync(f, "utf8"))))) throw new Error("Not a memory file")' "${files[@]}"

mkdir -p "$to/sites"
for file in "${files[@]}"; do cp "$file" "$to/${file#"$from/"}"; done

git add "$to"
if git diff --cached --quiet; then echo "Nothing new to remember."; exit 0; fi

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git commit -qm "Remember the weekly look"

# Someone may have merged while the pages were being read.
for _ in 1 2 3; do
  if git push -q origin HEAD:main; then exit 0; fi
  git pull -q --rebase origin main
done
echo "::error::main kept changing; the memory was not saved, so the next look tells this week's news again."
exit 1
