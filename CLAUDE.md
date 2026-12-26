# CLAUDE.md: NAMSA Resource Hub (v2, free-first)

Read `HANDOFF.md` (the spec), `PROGRESS.md` (the task board) and `PLACEHOLDERS.md` before doing anything. HANDOFF.md wins any conflict.

## Hard rules
- **Free by default.** No paid API calls and no secrets in any default code path. Use GitHub Actions and Pages (free on public repos), open-source libraries, and the keyless Federal Register API. Optional services sit behind adapters that default to off.
- **Don't block on manual steps.** Use a placeholder (`// PLACEHOLDER: <id>`, plus a row in PLACEHOLDERS.md) and keep going. The only question for Revnn is in HANDOFF §18.
- **For Malaysian students only.** List what is made for Malaysians or is open to someone like them in the official page's own words; "not stated" isn't enough (HANDOFF §1).
- The hub never answers questions about a student's own immigration status. No chatbot, no Q&A box. The counsellor sorts checked facts with buttons and never says "you are eligible" (HANDOFF §8). The hub links to official sources and tells students to confirm with their DSO.
- Every eligibility label and policy item shows its source link and its checked state (the display rule in HANDOFF §6). "Unclear" beats a guess.
- Nothing extracted automatically goes public until a volunteer merges the bot's PR. The bot commits only `data/state/` and `digests/` directly to `main`.
- Quotes are whole sentences taken verbatim from the page. Never paraphrase inside a quote.
- Policy copy is neutral and factual. No commentary, no predictions.
- Lead with what's available, but state citizenship restrictions early and plainly.
- Crawl politely: identify the bot, obey robots.txt, ≤ 1 request per second per host, program pages weekly.
- **PC first.** Design every page for a laptop or desktop screen (1440 and 1280 wide), then adapt it down to 375 with nothing lost.
- **Design with Impeccable.** `PRODUCT.md` holds the product truth and `DESIGN.md` the visual decisions once the first pages are built; read both before changing anything a visitor sees.
- Hub routes live under `/resources/` (the same path as today's Wix page). Route every link through the base-path helper.

## Workflow
- Claim a task in PROGRESS.md before editing its files, and mark it done with the commit hash.
- One verified feature per commit: typecheck, lint, tests, read the diff, then commit.
- Delegate to the subagents in `.claude/agents/` as HANDOFF §0 describes, in parallel where files don't overlap.
- Append a Handoff log entry to PROGRESS.md at the end of every session.

## Commands (keep this list current)
- `npm run dev` / `npm run build` / `npm run preview`
- `npm run dev:fixtures`: the dev server with made-up programs, to see the filled programs directory (never used by a build)
- `npm run check`: typecheck, lint, unit tests, zod validation of all content
- `npm run e2e`: Playwright and axe against the built site
- `npm run seed`: split `data/seed/*.json` into content files (drafts only)
- `npm run check:programs` and `npm run watch:policy`: the pipeline (add `--dry-run` to write to `data/proposals/`; add `--fixtures` to use `/fixtures`)
- `npm run eval:rules`: classifier accuracy on the saved fixture pages
- `npm run find`: the finder crawls the official sites in `data/finder/sites.json` into `data/proposals/finder/` (`--only <id>`, `--max-pages`, `--minutes`, `--fresh`)
- `npm run look`: the weekly look, which reads only what changed since last time and writes `data/proposals/look/report.md` (`--only <id>`, `--memory <dir>` for a trial, `--list-first`, `--minutes`, `--max-requests`)
- `npm run find:measure`: the finder's facts against an answer key (`--key --pages --truth --half tune|hold`)
- `npm run campus -- <id>`: reads one university's public pages and writes a sheet of their own sentences to `data/proposals/campus/<id>/` (`--minutes`, `--open`, `--saved`, `--no-browser`); the list is `data/finder/campuses.json`
- `npm run campus:measure -- <id>`: that sheet against the facts found by hand (`--misses`)
- `npm run links`: lychee link check
- `npm run placeholders`: list open placeholders
- `npm run new:program -- --slug <slug> --url <url> --pillar <pillar>`
