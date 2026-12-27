# NAMSA Resource Hub: build spec for Claude Code (v2, free-first)

*Prepared 2026-12-21 for Revnn, NAMSA Welfare & Advocacy Officer. **v2 replaces the first draft.** It takes Wix, paid APIs and account setup out of the critical path. It's built from the NAMSA Resource Hub research (Aug–Oct 2026), the Cal Hacks 13.0 toolkit doc, mynamsa.org, and a policy check on 2026-12-21.*

Read this whole file before writing code, then `PROGRESS.md` and `PLACEHOLDERS.md`. If anything disagrees with this file, this file wins.

---

## 0. How to work

- **You are the orchestrator:** you plan, delegate, review and integrate. Three subagents live in `.claude/agents/`:
  - `module-builder` (Sonnet) builds exactly one scoped task from PROGRESS.md, with tests. It doesn't commit.
  - `source-checker` (Haiku) does read-only web checks: it resolves official URLs, confirms quotes, dates and statuses, and reports broken links.
  - `reviewer` (Opus) gives a fresh-eyes review of a finished milestone against §2 and §17.
- **Parallelise.** Run module-builders together when their files don't overlap, and split verification into slices for several source-checkers at once.
- **Use PROGRESS.md as shared memory.** Claim a task (`[~] claimed: <agent> <date>`) before touching its files. Mark it `[x]` with the commit hash when it's done. Log every judgment call in the Decisions log. Append to the Handoff log at the end of every session.
- **One verified feature per commit.** Run `npm run check` (and `npm run e2e` for UI work), read the diff, then commit.
- **Never block on a manual step.** Anything that needs an account, DNS, a person's name or a human decision gets a placeholder (§14, PLACEHOLDERS.md), and you keep going. The only question for Revnn is in §18.
- **v1 needs no secrets and no paid APIs.** If you catch yourself reaching for an API key, stop and use the free or open-source route in this file.

---

## 1. What you're building

NAMSA (National Assembly of Malaysian Students in America) needs the current, F-1-aware source that Malaysian students in the US trust. It is **not** another transfer one-stop shop. NAMSA's edge is trust and distribution inside one community.

**The goal since 2026-12-23 (Revnn): a personal counsellor for Malaysian students,** fed by a crawler that finds and checks the facts. The hub keeps to what is specifically available to Malaysian students: made for Malaysians, or open to someone like them in the official page's own words (any nationality, international or F-1 students). "Not stated" isn't enough to be listed. General F-1 rules stay only as far as a Malaysian student needs them, in short, with the official link. Where an older line in this file says more (six pillars, 48 programs, listing closed programs), this paragraph wins.

**Audience:** Malaysian students already in the US on F-1 come first, at any school and in any year. Transfer, summer and research options are for all of them, not only for community college students. Students in Malaysia's ADTP/ADP programmes heading to US universities come next. They mostly read on a computer (Revnn, 2026-12-21), so pages are designed for a laptop or desktop screen first, and still work well on a phone.

**Revnn's constraints (Dec 2026):**
1. **NAMSA may leave Wix in 2027.** This repo is the start of NAMSA's own website. The hub lives at `/resources/`, the same path as today's Wix Resources page, so links keep working after a migration. Other NAMSA pages can be added later.
2. **No manual setup now.** Placeholders stand in for every account, DNS record and contact detail until someone has time.
3. **As little API-reliant compute as possible.** v1 runs on GitHub's free tier (Actions and Pages, both free for public repositories), open-source libraries, and the free, keyless Federal Register API. It makes no paid API calls.

**Three layers:**
1. **The counsellor and its pages:** a hub home that opens with the counsellor (§8), and pages for what it draws on: three pathways (Transfer to a US university; Summer research and courses; A term abroad), then sponsors and money, work and going home, and Malaysian offices and papers.
2. **Immigration & Status:** six plain-language guides, an official-links directory, and a live policy tracker.
3. **The live loop:** scheduled checks of official program pages (weekly) and immigration sources (daily). Deterministic extraction quotes the rule word for word, a NAMSA volunteer approves by merging a pull request, the site rebuilds, and students get the change through calendar and RSS feeds.

**"Live" means:** deployed at a public URL (GitHub Pages), with data that stays current through that loop. A chatbot can't keep data checked, quote the rule, or push updates, and that loop is the product.

---

## 2. Non-negotiables

1. **The hub never answers questions about a student's own immigration status.** There's no chatbot, no Q&A box, and no "check my eligibility" tool. The counsellor (§8) is none of these: it only sorts checked facts by year, field, sponsor and place and shows the official page's words; it never asks about a visa or status, and never says "you are eligible". Immigration pages explain general rules from official sources and send students to their DSO.
2. **Every eligibility label and every policy item shows its source link and its checked state** (§6, display rule). "Unclear" beats a guess.
3. **A wrong label should cost a student one click to the source, never a missed deadline.** The official link is always one tap away.
4. **Nothing extracted automatically is published until a NAMSA volunteer approves it,** and approval means merging the bot's pull request. The bot may commit only machine state (`data/state/`) and digests directly to `main`.
5. **Quotes shown as "the rule" are verbatim.** The extractor quotes whole sentences taken from the page text, so this holds by construction. Never paraphrase inside a quote.
6. **Policy copy is neutral and factual:** what a rule does, its status, its dates, who it affects, and where to verify it. No commentary, no predictions, and the same tone whichever way a change cuts.
7. **Frame things positively, but state limits honestly.** Lead with what's available, and state citizenship restrictions early and plainly. Well-known programs that are closed to F-1 students get one sentence with its source, not an entry.
8. **Always flag institutional variation.** Tell students to confirm with their own school.
9. **Crawl politely.** Identify the bot, obey robots.txt, make at most 1 request per second per host, and check program pages weekly at most.
10. **Privacy:** v1 collects no personal data. No sign-ups, no cookies, no analytics.
11. **No secrets** in the repo, logs or tests. Workflows use only `GITHUB_TOKEN` with least-privilege permissions.
12. **The default path is free.** Every optional paid or account-based service sits behind an adapter or config flag that defaults to off (§20).

---

## 3. Scope

**In v1:**
- A placeholder root page, the hub home with the counsellor, three pathway pages, pages on sponsors, work at home and Malaysian offices, a programs directory, Immigration & Status (landing, live tracker, six guides, official links), Updates (change log with RSS), Subscribe (calendar and RSS), About, and a 404 page.
- The live loop for the listed programs and 16 watched immigration sources, one of them the Federal Register watcher.
- Bot pull requests as the review queue; a weekly copy-paste digest for NAMSA's channels; a link checker.
- A GitHub Pages deployment, **only if Revnn says yes in §18**. Otherwise everything runs locally and publishing stays a placeholder.

**Later, with placeholders now (§20):** email alerts, a custom domain, an editing UI for non-technical volunteers, an LLM assist, moving other Wix pages over, WhatsApp, mentor matching, and Malay or Mandarin translations.

---

## 4. Architecture

```
GitHub Actions cron (free on public repos)
  check-programs (weekly) ─► fetch (robots, UA, ≤1 rps/host; headless Chromium only for flagged pages)
                             ─► normalise ─► sentences ─► evidence (topic filters) ─► evidenceHash
        unchanged ─► commit data/state/checks.json ─► dispatch deploy ─► "Checked <date>"
        changed   ─► rule-based extraction (F-1 label + verbatim sentence, dates, money, status)
                     ─► validate (zod + tests) ─► update rolling PR "bot/programs"
  watch-policy (daily)   ─► Federal Register API (free, no key) + tracker pages ─► rolling PR "bot/policy"
  links (weekly)         ─► lychee ─► issue "Broken links"
Volunteer merges PR ─► push to main ─► deploy ─► GitHub Pages
   static Astro site + Pagefind search + ICS calendar feeds + RSS
```

| Layer | Choice | Why |
|---|---|---|
| Site | Astro (latest stable), TypeScript, content collections with zod schemas, one small client island for the program filters, Pagefind static search | Open source, static, fast; JSON and Markdown validated at build |
| Hosting | GitHub Pages | Free for public repos; a custom domain can be added whenever NAMSA's DNS is ready |
| Schedules & pipeline | GitHub Actions on standard runners; Node 22 + `tsx` scripts in `/pipeline` | Free and unlimited on public repos; the same scripts run locally |
| "Database" | JSON files in the repo | Free, reviewable diffs, full history, portable anywhere |
| Review / admin | GitHub pull requests opened by `peter-evans/create-pull-request` | A free audit trail and no login system to build |
| Extraction | Deterministic: `cheerio`, `Intl.Segmenter`, regex classifiers, `chrono-node` | Zero API cost, and quotes are verbatim by construction |
| JS-heavy pages | Playwright headless Chromium, installed in the workflow only when a source needs it | Open source, and free on public-repo runners |
| Policy feed | Federal Register API | Free, keyless, structured |
| Link checks | `lychee` via `lycheeverse/lychee-action` | Open source |
| Alerts | ICS calendar feeds, RSS/Atom, weekly plain-text digest | No accounts and no personal data |
| Tests | Vitest, Playwright, `@axe-core/playwright`, `ical.js` for ICS validation | Open source |

**Running cost: $0 a month.** Building it uses Revnn's Claude Code plan. The Cal Hacks toolkit choices (Convex, Claude API, Azure, Resend, Apify) become optional upgrades in §20.

**GitHub Actions behaviours you must design around:**
- **Events from `GITHUB_TOKEN` don't start other workflows,** except `workflow_dispatch` and `repository_dispatch`. Bot commits won't trigger a deploy, so the checker runs `gh workflow run deploy.yml` after committing. Bot PRs won't trigger CI, so the checker runs schema validation and data tests itself before it opens or updates a PR.
- **Scheduled workflows in a public repo are disabled after 60 days without repository activity.** The weekly state commit counts as activity. As a backstop, `watch-policy.yml` runs `gh workflow enable` for every scheduled workflow on the 1st of each month (`actions: write`).
- **Opening PRs from Actions needs the repo setting "Allow GitHub Actions to create and approve pull requests".** It's set by `gh api` in M6. If it can't be set, fall back to pushing the bot branch and opening or updating an issue with a compare link.
- **Cron runs are best-effort and can start late.** Nothing may depend on an exact time.

---

## 5. Repo layout

```
/src
  /pages                 Astro routes (§8). Hub routes live under /resources/
  /components /layouts
  /lib                   labels, display rule, dates, base-path helper, feeds (ics, rss)
  /config/site.ts        every placeholder value, each marked `// PLACEHOLDER: <id>` (§14)
  /content
    /pages/**            moved from content/site/** (markdown + frontmatter)
    /programs/*.json     one file per program (§6)
    /policy/*.json       one file per policy item
    /updates/*.json      public change-log entries
    links.json, sources.json
/pipeline                fetch, browserFetch, normalise, sentences, evidence, classify, dates, money,
                         status, propose, report, federalRegister, trackers, digest, cli
/data
  /seed                  provided seeds (move data/*.json here); read-only inputs
  /state/checks.json     bot-owned machine state; the only data file the bot commits to main
  /state/runs.json       last 20 run summaries
  /proposals             local-run output (git-ignored)
/digests                 weekly digests (bot commits)
/fixtures                saved HTML pages + expected labels for the rule eval
/tests /e2e
/docs                    reviewer-guide.md, architecture.md, editor-notes.md (moved from content/)
/.github/workflows       ci.yml, deploy.yml, check-programs.yml, watch-policy.yml, links.yml
/.github/ISSUE_TEMPLATE  report-problem.yml
PLACEHOLDERS.md
```

---

## 6. Data model (files + zod schemas)

**Program** (`src/content/programs/<slug>.json`). Humans change it only through PRs.
```ts
{
  slug, name, org,
  pillar: "cc_adtp_transfer"|"university_transfer"|"summer"|"study_abroad"|"exchange"|"research",
  kind: "program"|"program_family"|"scholarship"|"deadline_page",
  officialUrl, summary /* ≤ 280 chars */, location?, format?,
  ccFriendly?: boolean, paid?: boolean, offCampus?: boolean,
  cost?: { text, amount?, currency?, quote }, stipend?: { text, amount?, currency?, quote },
  deadlines: { label, date: "YYYY-MM-DD" | null, rolling: boolean, rawText, quote }[],
  applicationStatus: "open"|"closed"|"opens_soon"|"unknown", applicationStatusQuote?,
  f1: { label: "open"|"restricted"|"check_with_program"|"unclear", quote?, sourceUrl?, note? },
  status: "draft"|"published"|"archived",
  verifiedAt?: "YYYY-MM-DD",            // set in the PR a volunteer merges
  approvedEvidenceHash?: string,         // the page evidence the published facts were checked against
  tags: string[],
  seedMeta?: { expectedF1, researchNotes, researchQuote, findHint }   // never rendered
}
```

**Machine state** (`data/state/checks.json`, bot-owned), keyed by source id (`program:<slug>`, `policy:<id>`, `guide:<id>`):
```ts
{ url, finalUrl?, fetcher: "fetch"|"browser", lastFetchedAt, lastOkAt?, httpStatus?,
  latestEvidenceHash?, pendingSince?, consecutiveFailures: number,
  needsManualCheck?: "blocked"|"robots"|"js"|null, seenFrDocuments?: string[] }
```

**Display rule.** This is what keeps "last checked" honest:
- `latestEvidenceHash === approvedEvidenceHash` → **"Checked <lastOkAt>"**
- they differ → **"This page changed on <pendingSince>. Update pending review; check the official page."**
- `consecutiveFailures ≥ 3` or `needsManualCheck` → **"Couldn't check automatically since <date>. Use the official page."**
- `status !== "published"` → never rendered.

**Policy item** (`src/content/policy/<slug>.json`): `slug, title, status` (enum below), `summary` (neutral, ≤ 700 chars), `whoItAffects`, `whatToDo` (always routes to the DSO), `timeline[{date, event, sourceUrl|null}]`, `officialSources[{label,url}]`, `trackers[{label,url}]`, `published`, `verifiedAt?`, `needsVerification`, `verificationNotes?`.
Status enum: `proposed | final_not_yet_effective | in_effect | paused_by_court | vacated | not_being_enforced | enacted_not_collected | withdrawn | unclear`.
Policy display: show **"Reviewed <verifiedAt>"**. If any watched source related to the item has `pendingSince` set, add **"A source changed on <date>. Update pending review."**

**Update entry** (`src/content/updates/<YYYY-MM-DD>-<slug>.json`): `{ date, entityType: "program"|"policy"|"page", entitySlug, summary, sourceUrl }`. The bot drafts these in its PR and the reviewer edits the wording.

**Research facts** (second round, 2026-12-24). The rows of the research passes (sponsors, services, routes, work at home, programs) were each read at their official page and read again by a second reader. They are page copy, like the guides: each keeps its word-for-word quote, its link and the day it was read, and shows **"Read on <date>"**. They never say "checked" or "approved" until a volunteer's merge says so. A fact whose date has passed shows its next round as "not announced"; one not read again for 120 days says "check the page first". The pages and the counsellor read the same files, so they can't disagree. What the finder proposes later goes through the bot's pull request like everything else it extracts.

One file per fact in `src/content/facts/<slug>.json` (`factSchema`): what it is, `answer` (`yes`, `ask` when the page doesn't settle it, `no` with the reason), whom it is `for`, the `rule` itself in one or two plain sentences (every fact on a worry page has one), the quotes with their pages (a Malay quote has a short English gloss, marked as ours), what it gives and needs, its dates, what to do first and whom to ask. `for.sponsor` with `self` marks an award for people nobody sponsors: a sponsored student sees it under "Not for you". In a page's Markdown, `<!-- facts: slug-a, slug-b -->` puts those facts there. A fact that the bot also watches as a program names it, and once a volunteer has approved that program its dates win.

A fact may name one **`campus`** (`src/lib/campuses.ts`). It says what is different at that university or community college only (its own CPT and OPT rules, its money, A-Level credit, winter housing, halal food, a prayer room; at a community college first of all the way to a university), at most ten for each, and never what every campus has. It stands only on that campus's page, `/resources/campus/<id>/`, and in the list of a student who picked that campus, never on another page, in "Closing next" or in a feed. The page shows all of the campus's facts by itself; its file name begins with the campus's id. A page says when the oldest of its facts was read, and after 60 days that a re-check is due; each card says "check the page first" after 120. Sentences of our own about a campus, if there are any, are in `src/content/pages/campus/<id>.md`, without a head.

**F-1 label meanings.** Apply them strictly:

| Label | When the source page… | Badge text |
|---|---|---|
| `open` | explicitly admits international, non-US-citizen or F-1 students, or says "regardless of citizenship" | Open to F-1 students |
| `restricted` | explicitly limits eligibility to US citizens, nationals and/or permanent residents (with or without DACA) | US citizens / PRs only |
| `check_with_program` | says eligibility depends on funding, site or position, or contains conflicting statements | Depends: check with program |
| `unclear` | doesn't say | Not stated: ask the program |

---

## 7. The live loop (deterministic)

### 7.1 Workflows (UTC, best-effort)
- **`check-programs.yml`** runs weekly (Mon 15:00) and on dispatch. It checks program pages and guide sources, writes state, drafts the digest, and updates the PR.
- **`watch-policy.yml`** runs daily (14:00) and on dispatch. It covers the Federal Register and tracker pages, and runs the monthly keepalive.
- **`find-facts.yml`** runs on dispatch only, until a fresh reviewer can no longer trick the finder (§7.10). It proposes facts on `bot/finder`, and nothing else of its run reaches the repo.
- **`weekly-look.yml`** runs weekly (Wed 16:20) and on dispatch. It asks the pages behind the facts and the listed sites what changed (§7.10), writes the news into one issue, and only then commits its memory (`data/state/look/`).
- **`links.yml`** runs weekly (Thu 09:00) and on dispatch. It runs lychee over the built site and data, then updates the issue.
- **`deploy.yml`** runs on push to `main`, on dispatch, and daily at 07:00 as a backstop.
- **`ci.yml`** runs on pull requests from humans.
- **Locally,** `npm run check:programs`, `npm run watch:policy` and `npm run links` do the same work. With `--dry-run` they write to `data/proposals/` and print the PR body instead of pushing; with `--fixtures` they use the saved pages in `/fixtures`.

### 7.2 Fetch and normalise
- Send the user agent `NAMSA-ResourceHub-Bot/1.0 (+<siteUrl>/resources/about/#bot)`, check robots.txt with `robots-parser`, time out at 20 s, retry once on 5xx or a timeout, keep at least 1 s between requests to the same host, run at most 4 at once, cap bodies at 3 MB, and record the final URL.
- **403 or 429**, which runner IPs sometimes get: set `needsManualCheck: "blocked"` after 2 tries in a row and don't hammer the site. These sources are listed in the PR under "Manual checks needed".
- **JS shell** (fewer than 400 characters of text, or an empty app root): switch that source to `fetcher: "browser"` and fetch it with Playwright Chromium. Install Chromium in the workflow only when at least one source needs it. If it still fails, set `needsManualCheck: "js"`.
- **Normalising** uses `cheerio`: drop `script, style, noscript, nav, header, footer, aside, form, iframe, svg` and cookie, consent and newsletter blocks; prefer `main`, then `article`, then `body`; keep block boundaries as newlines; apply Unicode NFKC; collapse whitespace.
- Full page text is never committed. For debugging, upload it as an Actions artifact with 7-day retention.

### 7.3 Evidence (the noise filter)
- Split the text into units with `Intl.Segmenter('en', { granularity: 'sentence' })`, and also treat each line (a list item or table row) as a unit. Trim units to 400 characters.
- Keep the units that match at least one topic, and tag them:
  - **eligibility:** `citizen|citizenship|permanent resident|green card|international|non-?U\.?S\.?|F-1|visa|DACA|foreign national|eligib`
  - **deadline / dates:** `deadline|due|apply by|submit(ted)? by|priority|applications? (open|close|are due|accepted)` and month-name or numeric dates
  - **money:** `\$\s?\d|USD|US\$|stipend|tuition|fee|cost|award|scholarship`
  - **status:** `applications? (are|is) (now )?(open|closed)|not (currently )?accepting|will open|has passed`
- `evidenceHash` = sha256 of the sorted, de-duplicated evidence units. Edits to news, navigation or footers don't change it, so they never reach a reviewer.

### 7.4 Extraction (no LLM)
- **F-1 label:** run the classifier over the eligibility units.
  - **Restricted patterns** (examples): `\b(must|need to|required to)\b.{0,40}\bbe\b.{0,20}\bU\.?\s?S\.?\s+(citizen|national)`; `\bU\.?\s?S\.?\s+citizens?\b.{0,40}\b(or|and|,)\b.{0,30}\b(permanent residents?|nationals?|green card)`; `\bonly\b.{0,30}\b(U\.?\s?S\.?|United States)\s+citizens?`; `\b(international|non-?U\.?\s?S\.?|foreign)\s+(students|citizens|nationals|applicants)\b.{0,30}\bnot\s+eligible`; `\bnot\s+(open|available)\s+to\s+(international|non-?U\.?\s?S\.?|foreign)`.
  - **Open patterns:** `\b(international|non-?U\.?\s?S\.?|foreign)\s+(students|citizens|nationals|applicants)\b.{0,40}\b(are|is|may|can)\b.{0,20}\b(eligible|welcome|encouraged|apply|considered)` (negation guard: no `not` between them); `\b(regardless|irrespective)\s+of\s+(citizenship|nationality)`; `\bdoes\s+not\s+(require|stipulate)\b.{0,30}\bcitizenship`; `\bno\s+citizenship\s+requirement`; `\bF-1\b.{0,40}\b(eligible|welcome|may apply|can apply)`; `\bopen\s+to\s+(all|international)\s+students`. A weak pattern, `from around the world` near students, applicants or undergraduates, gives `open` with the flag `weak_signal`.
  - **Check patterns:** `\b(depend(s|ing)?\s+on|varies\s+by)\b.{0,30}\b(funding|site|position|program)`; `\b(some|certain)\s+(positions|sites|programs|projects)\b.{0,40}\b(open|available)\s+to\s+(international|non-?U\.?\s?S\.?)`.
  - **Decision:** both restricted and open matches → `check_with_program` with the flag `conflicting_statements`. Otherwise restricted → `restricted`, open → `open`, check → `check_with_program`, and no match → `unclear`. The quote is the strongest matching unit, verbatim.
- **Dates:** run `chrono-node` in strict mode on deadline and status units. Accept a date only if the year is in the unit, or can be inferred from the page's own upcoming-cycle mentions (e.g. "Summer 2027"); flag inferred years `year_inferred`. The label is the text before the date, or "Application deadline". `rolling` = `/rolling/i`. Sanity window: today − 400 days to today + 730 days.
- **Money:** amounts (`$`, `USD`, `US$`, with per week/month/semester/year) within 60 characters of stipend, fee, tuition, cost or award go to `stipend` or `cost`. Flag `multiple_amounts` when there's more than one.
- **Status:** apply the open, closed and opens-soon patterns to the status units.
- **Seed check:** if `seedMeta.expectedF1` disagrees with the label, flag `disagrees_with_research`.

### 7.5 Proposals → the review PR
- There's one rolling PR per stream, on branches `bot/programs` and `bot/policy`, updated in place.
- The PR edits program JSON files: it proposes field values, sets `approvedEvidenceHash` to the new hash and `verifiedAt` to today, and adds draft `updates/*.json` entries. **Merging is the volunteer's approval.** Reviewers can edit any file in the PR branch, or revert individual files, before merging.
- **PR body** (generated markdown):
  - counts
  - for each program: a link to the official page, a before → after table, the evidence quotes as blockquotes, flags, and a checkbox
  - **Manual checks needed:** blocked, robots, JS or failing sources
  - **Guide sources changed:** which `/resources/immigration/*` guides cite a URL whose evidence changed
- Before pushing, the script runs zod validation over all content and the data unit tests.
- **Every run** commits the updated `data/state/checks.json` (and the digest) directly to `main`, then runs `gh workflow run deploy.yml`. State changes are `lastOkAt` for each source, plus `latestEvidenceHash` and `pendingSince` for sources whose evidence changed. That way the site shows "update pending review" straight away, while the content change waits in the PR. With no material change, the state commit is the only change.
- **First run (seeds):** the PR sets `status: "published"` only when the URL resolved (2xx) **and** the F-1 label came from a strong pattern or matches `seedMeta.expectedF1`. Everything else stays `draft` with flags, for the reviewer to decide.

### 7.6 Policy watch (daily)
- **Federal Register:** query `https://www.federalregister.gov/api/v1/documents.json` (free, no key) for documents published since the last run (first run: since 2026-12-01). Filter to DHS, USCIS, ICE, State and Labor, confirming the agency slugs at `/api/v1/agencies`. Use these terms, one query each: F-1, nonimmigrant students, practical training, SEVIS, Student and Exchange Visitor, exchange visitor, duration of status, H-1B, student visa. De-duplicate with `seenFrDocuments` in state.
  - Each new relevant document becomes a **draft policy file**: the FR title; a status mapped from the type (Proposed Rule → `proposed`; Rule → `final_not_yet_effective` or `in_effect` by `effective_on`; Presidential Document → `in_effect` or `unclear`); the FR abstract as `summary`, flagged `rewrite_plain_language`; a timeline row; the FR `html_url` as the official source; `published: false` and `needsVerification: true`.
  - If it shares a docket number or a strongly similar title with an existing item, it proposes a timeline row on that item instead.
- **Tracker and official pages** (`data/seed/sources.seed.json`): the evidence is units with legal or status keywords (`vacat|injunct|stay(ed)?|enjoin|appeal|judgment|ruling|effective|final rule|proposed rule|comment|suspend|rescind|withdraw|collect|fee|proclamation`) plus dates. On a change, the PR gets a section for each related policy slug, with added and removed evidence quoted and a **suggested** status only when a single unambiguous keyword maps to one. The reviewer edits the status, timeline and summary.
- **Keepalive** on the 1st of each month: `gh workflow enable` for every scheduled workflow.

### 7.7 Link checker
lychee runs over the built `dist/` and the data files. It excludes `mailto:` and a short allowlist of sites known to block bots, and opens or updates an issue titled "Broken links" with the failures. (Issues opened with `GITHUB_TOKEN` don't need the PR setting.)

### 7.8 Optional assist (off by default)
`ASSIST_PROVIDER=none` is the default. A local-only `ollama` adapter is a stretch goal for M7: on a volunteer's own computer, it can re-examine flagged items with an open-source model and append "Suggestion (local model, unverified)" to the dry-run report. It never runs in CI and never writes published fields.

### 7.9 Health
Each run writes a summary (fetched, changed, failures, manual checks) to the Actions job summary and to `data/state/runs.json`. The site footer shows "Last automatic check: <date>".

### 7.10 The finder (second round, 2026-12-24)
- `npm run find` starts at the front pages in `data/finder/sites.json` and follows links **inside those official sites**, best link first (words in the link's text and address, English and Malay). The rules of §7.2 hold: named bot, robots.txt at every hop, one request a second per host, four at once, never a login or a form. Caps: 40 pages, 8 PDFs and 5 browser loads per site, 30 minutes per run. It resumes after a stop.
- It keeps only plain text, in `data/proposals/finder/` (never committed). What it can't read (robots, blocked, a scan, a broken certificate) goes on an open-by-hand list. A certificate is never ignored.
- The facts step finds whole sentences by kind (who, gives, asks, date) and the page's limits (age, grade, year, Bumiputera status). A sentence that seems to say "may apply" is only ever a reason to **look**: the pull request lists the page under "Worth a look", with its limits and doubts, and makes no file. The rules rank the list; they don't decide. (Even after the rules were turned round, most made-up pages they had never seen still got a wrong "yes"; on 412 real pages they gave none.)
- For the facts already on the site it checks every quote. A fact gets a new `readOn` only when each quote still stands as a sentence of its own, not under or beside a no, and its page shows no new closing, limit, no or date. Anything else goes under "Look at these again" and keeps its old date.
- Text from a page stands in code spans in the pull request, so it can't become a link, a mention or markup.
- `npm run find:measure` compares it with an answer key read by hand. A wrong "may apply" counts ten times a missed one. Rules are tuned on half of the sites and judged on the other half.
- It proposes; a volunteer approves. It has no schedule until a fresh reviewer can no longer trick the check on the facts already here.

**The weekly look** (`npm run look`, third round, 2026-12-25) is the cheap half of it: the same rules and politeness, with a memory.
- It asks every page behind a fact, and every site in the list, only for what changed (`ETag`, `Last-Modified`, sitemaps, a fingerprint of the text). No browser, no model; ten minutes, 3,000 requests and 20 pages a site at most. What a run doesn't get to stays as it was and goes first next time.
- It says which of our quotes no longer stand on their page, which dates have passed or are new, and at most ten new pages worth a person's look. It claims nothing, changes no fact and makes no file for the site. The first look at a site only learns what is there.
- A server's "not changed" never answers a question we didn't ask: an edited fact is read in full, and so is every page once in eight weeks. Pages that don't answer go last, so they can't keep us from the others on their host.
- Its memory, `data/state/look/`, is public machine state: addresses, validators, fingerprints, days and our own quotes, never the text of a page. It is written only after the report, so a run that is stopped tells its news next time.
- **New** means: on a list or a page we had read before, and not there then. Links on a page we read for the first time, a site rebuilt under other addresses, a site whose line in our list changed, and sitemap files we hadn't opened are learned, not told. A page that changes is news only when it says something else: its sentence for us, a round that is open again, a new date.
- A bot check, a login or a notice of works sent in a page's place is "turned away", never a lost quote. A new or changed page that gives no answer at two looks goes to a person by its address.
- What can't be read is news once: at once when it is lasting (moved, forbidden, needs a browser), after three looks when it may pass.
- It runs every Wednesday since a second session tried to break it and a third one its repairs (51 attacks on made-up sites, 44 of which got through; all are tests now). One issue, "The weekly look": opened when there is news, later weeks added as comments while it is open.

**One campus** (`npm run campus -- <id>`, 2026-12-26) reads one university for a person who writes its cards. It is run by hand on somebody's own computer, never on a schedule.
- `data/finder/campuses.json` has a line for each university: its domain and the front pages of up to nine offices. From there it follows links and sitemaps **inside that university's domains** for five minutes at most, topic by topic (money, CPT, OPT, travel, insurance, A-Levels, the students' group, halal food, prayer, the winter break, tax, food), so that none eats the time. The rules of §7.2 hold, and it asks at most two pages a second of the whole university. A refusal (robots.txt, 403) is final. When a university says "too many requests" it slows down, and stops after five of those. The browser is only for pages that come back without text.
- It writes a sheet to `data/proposals/campus/<id>/` (never committed): the pages' own sentences, word for word, with link and day; then what refused us, to open by hand; then the topics it found nothing for. A second run says what is new, changed or gone. It claims nothing: a person writes each card from the page, and a second one reads it.
- `npm run campus:measure` holds the sheets against the cards on the site. The rules were tuned on eight universities and judged on ten others.

---

## 8. Public site

All routes go through a base-path helper, because the site is served from `/<repo>/` on GitHub Pages until there's a custom domain. Content files use canonical paths starting `/resources/…`. A rehype plugin prefixes `import.meta.env.BASE_URL` to root-relative links at build time.

| Route | Contents |
|---|---|
| `/` | **Placeholder** NAMSA landing: "NAMSA's new home is being built. Visit mynamsa.org", with a big link to the Resource Hub |
| `/resources/` | Hub home from `pages/home.md`; the counsellor's first question; "Closing next" (the six soonest dates); all pages (from each page's `hook` and `order`); "What changed recently"; tracker teaser; subscribe call-to-action |
| `/resources/counsellor/` | "Your list", the counsellor. The answers stand in the address after `#`, which never leaves the browser. The campuses' cards come in one file, `/resources/counsellor/campus-cards/`, that the page loads for everybody before any answer: never a file for each campus, because the request would say which one |
| `/resources/sponsors/`, `/resources/work-at-home/`, `/resources/malaysian-offices/` | Pages built from the research facts (§6): money and sponsors' rules; internships, first jobs and degree recognition; offices by state, passports, emergencies, voting and tax |
| `/resources/campus/` and `/resources/campus/<id>/` | "On your campus": the way in, with every university and community college we have read by name and state and a field to find it (the whole list without scripts), and one page for each, with only what is different there. The addresses of the one page they used to share (`#ohio-state`, `#f-ohio-state-grant`) still arrive |
| `/resources/worries/` and `/resources/worries/<slug>/` | "Something is worrying me": one page per worry, in a student's own words (third round). See "Worry pages" below |
| `/resources/pathways/<slug>/` | Pillar copy, then "Programs in this pathway" (left out when empty), the last-verified line, sources, and point of contact |
| `/resources/programs/` | Server-rendered list plus a filter island: search, pillar, F-1 label (with an "Open to F-1 only" toggle), CC-friendly, paid, deadline window, application status; sorted by next deadline. A detail drawer opens at `?p=<slug>` |
| `/resources/immigration/` and `/resources/immigration/<guide>/` | Status banner, live tracker, six guides, official-links directory |
| `/resources/updates/` and `/resources/updates/feed.xml` | Change log and its RSS feed |
| `/resources/immigration/feed.xml` | RSS feed of policy items |
| `/resources/subscribe/` | How to add the calendar feeds (Google, Apple, Outlook) and the RSS feeds; "Email alerts are coming" (placeholder) |
| `/resources/calendar/all.ics`, `/resources/calendar/<pillar>.ics`, `/resources/calendar/programs/<slug>.ics` | Deadline calendars (§10) |
| `/resources/about/` | How it works, the rules, `#bot` crawler policy, privacy, report a problem |
| `/404` | |

Slugs: `transfer`, `summer`, `term-abroad`. The six earlier slugs (`cc-adtp-transfer`, `university-transfer`, `summer-programs`, `undergraduate-research`, `study-abroad`, `exchange-programs`) redirect to them. Guides: `maintaining-status`, `transferring-schools`, `working-on-f1`, `travel-and-visas`, `after-graduation`, `getting-help`.

- **Counsellor:** at most seven questions, all to tap or pick and all skippable: what are you after, where are you now, which year, which field, who pays, which of the campuses we have read is theirs (it settles the state; a community college student is offered the community colleges, a university student the universities), which US state. Then a list in this order: do this first (what the sponsor must agree to, or whom to write to where we don't know its rule), for work the kinds that are allowed in the US as lines into the guide, coming up (by date), what is different at their campus, any time, the site's own pages on it, not for you and why, ask a person. For passports and papers the Embassy's emergency line stands on top and the tax forms come last. A question about someone's own visa or status is sent to the international office beside the questions. A student is only told "not for you" when the page's own words say so. Every line opens to its quote, link and date. It runs in the browser with no server; the answers stay in the browser and one button clears them; the list prints, and its dates go into a calendar. It never asks for a name, visa, status, religion, income or grades: where a rule depends on one, it shows the rule. "We don't know" is an answer, with a person to ask. Without JavaScript the same facts are on the pages.
- **Worry pages** (`src/content/pages/worries/`): a lead, then always *Right now* (one to three steps), *This week*, *Whom to ask*, *What the rule says* (facts from the shared list, §6), *What we don't know*. The international office comes before any step that touches status; a deadline is never played down; nothing is promised, and nothing is said about the reader's own status. 911 and 988 stand on every page, and first of all where somebody could be in danger. Every rule and number has its quote, link and the day it was read; advice without a rule behind it is only what a sensible friend would say. Facts that belong only here have the topic `worry` and never enter the counsellor's lists. In the frontmatter, `worry.say` holds other words a student would type (English and Malay); the search knows an English word in any form, and a word out of the middle of a longer phrase doesn't bring up a page by itself, except the one about a crisis. The first lines answer the question in the title. Each fact there has a `rule`, one or two plain sentences that stand on the card; the quote stays folded. In the frontmatter too, `worry.messages` the messages to copy (blanks as `[your name]`, no real address or number), `worry.list` the counsellor wish it leads to, and `worry.danger` puts 911 and 988 above the title. The search and the messages work in the page only: nothing typed is sent, stored or put in the address. "Leave this page" replaces the page with weather.gov.
- **ProgramCard:** name, org, pillar chip, EligibilityBadge, next deadline, cost or stipend, "CC-friendly" tag, **Add to calendar**, and **Official page ↗**. Expanding the badge shows "“<quote>” · Source ↗" and the display-rule line.
- **CPT hint:** when `paid && offCampus` and the label is `open`, show "Paid and off-campus? You'll usually need CPT; ask your DSO" (linking to working-on-f1).
- **Dates** look like "1 Feb 2027", with a relative hint ("in 12 days").
- **Immigration banner** on every `/resources/immigration/` page: "This hub doesn't answer questions about your own immigration status. Your school's international student office (your DSO) is the authority on your SEVIS record. Talk to them before you act."
- **StatusChip text:** proposed → "Proposed, not in effect"; final_not_yet_effective → "Final, not yet in effect"; in_effect → "In effect"; paused_by_court → "Paused by a court"; vacated → "Struck down by a court"; not_being_enforced → "Not being enforced"; enacted_not_collected → "Law passed, not yet collected"; withdrawn → "Withdrawn"; unclear → "Unclear: check sources".
- **Search:** Pagefind over site content, in the header. It's content search only, never a question box.
- **Footer:** "NAMSA Resource Hub is run by volunteers of the National Assembly of Malaysian Students in America. Information here is general, changes often, and isn't legal advice. Always confirm with the official source and your school." Then "Last automatic check: <date>" and links to About, Report a problem, and mynamsa.org.

---

## 9. Review workflow (GitHub is the admin)

- Volunteers review the rolling PRs (`bot/programs`, `bot/policy`) and merge them. To change something, they edit files in the PR branch with GitHub's web editor.
- Write `docs/reviewer-guide.md`, one page covering:
  - reading the PR
  - when to choose "unclear"
  - writing a neutral policy summary
  - reverting a single item
  - publishing a draft (flip `status`)
  - adding a program (`npm run new:program -- --slug … --url … --pillar …`, or copy `src/content/programs/_template.json`)
  - fixing copy (edit markdown)
  - running a workflow by hand
- CODEOWNERS, branch protection and extra reviewers are placeholders (PLACEHOLDERS.md). Revnn is the only reviewer for now.

---

## 10. Subscriptions and alerts (no accounts, no personal data)

- **ICS feeds:** all-day events for each dated deadline; UIDs `<slug>-<label-slug>@namsa-resource-hub`, stable; `SEQUENCE` bumps when an event changes; `DESCRIPTION` holds the source link and the checked line; `X-WR-CALNAME` names the feed. Offer feeds for everything, per pillar and per program. The "Add to calendar" button gives a `webcal://` link, a `.ics` download, and short how-tos. Calendar apps refresh subscribed feeds on their own schedule, so say "usually within a day".
- **The facts' dates are in the feeds too** (everything, and per pathway): dates still to come of facts that are `yes` or `ask`, each saying "Read on ...". A fact whose program a volunteer has approved is left out, because the program's own events are there.
- **RSS:** all approved updates at `/resources/updates/feed.xml`, and policy items at `/resources/immigration/feed.xml`.
- **Weekly digest:** `check-programs.yml` writes the past week's approved updates as short, plain, link-friendly text to the job summary and to `digests/<YYYY>-W<ww>.md`. Volunteers paste it into NAMSA's WhatsApp groups, Instagram or newsletter, reaching students "where they already are".
- **Email alerts are a placeholder.** v1 collects no addresses. Provide a `Notifier` interface with a `none` implementation; §20 lists the options.

---

## 11. Design (NAMSA brand)

**Only the logo has to stay** (Revnn, 2026-12-21). Colours, type and layout are open: `PRODUCT.md` and `DESIGN.md` decide them, and the values below are today's mynamsa.org look, for reference. What still holds whatever the palette: every badge pairs an icon with text, text meets WCAG 2.2 AA contrast, fonts are open source and self-hosted, and body lines stay at or under 75ch.

Today's tokens are in `data/seed/brand.json`, extracted from mynamsa.org on 2026-12-21.
- **Colours:** primary `#0B4D44`, hover `#487A73`, muted `#85A6A2`, border `#C2D3D0`, page `#F4F6F3`, accent `#8DDF4D` (fills only, with dark text), accent-soft `#C8F598`, danger `#AA003B`, warning `#FFCB05` (dark text only).
- **Badges:** open = `#C8F598` background, `#0B4D44` text, check icon; restricted = `#AA003B` text on `#F9E6EC`, lock icon; check_with_program = `#C2D3D0` background, info icon; unclear = `#EEEEEE` background, `#444` text, dotted border, question icon. Always pair an icon with text.
- **Type:** Roboto, self-hosted (e.g. `@fontsource/roboto`, which is open source) at 400, 500 and 700; body 17px; line length ≤ 75ch.
- **Logo:** download it into `/public/brand/namsa-horizontal.png` now, so leaving Wix doesn't break it.
- **Feel:** students helping students. Warm, direct and uncluttered; PC-first (design at 1440 and 1280 wide, then adapt down to 375 with nothing lost); WCAG 2.2 AA. Tailwind or plain CSS custom properties are both fine; log the choice.

---

## 12. Content and seed ingestion
- **Move** `content/site/**` to `src/content/pages/**` and `content/editor-notes.md` to `docs/editor-notes.md`. Move `data/*.json` to `data/seed/`.
- **Frontmatter:** `slug, title, description, hook?, order?, pillar?, lastVerified, updated?, reviewEveryDays, contact?, sources[{label,url}], verify[]`. Render sources as a list at the bottom and lastVerified (plus updated) at the top. Callouts use `> [!NOTE]`, `> [!IMPORTANT]` and `> [!CAUTION]`.
- **Verification markers:** `verify:` items and inline `TODO(verify: …)` markers are open checks for M1.1. Fix the copy and add the source, or reword the claim to attribute it, or remove it, and log the outcome in `docs/editor-notes.md`. **A production build fails if any inline `TODO(verify` remains.**
- **Seeds:** `npm run seed` writes one file per program to `src/content/programs/` (`status: "draft"`, `seedMeta` filled), policy items to `src/content/policy/` (`published: false`), `links.json` (after the M1.1 link check), and `sources.json`. If an `officialUrl` is null, a source-checker must resolve it from `findHint` first (M2.2); if no official page can be confirmed, leave the program out and log it.

---

## 13. Privacy, security, accessibility
- v1 has no forms that store data, no cookies and no analytics. "Report a problem" is a GitHub issue form plus an email link.
- **Workflows:** give each job a least-privilege `permissions:` block. Pin third-party actions to full commit SHAs. Use no secrets beyond `GITHUB_TOKEN`.
- Escape crawled text and never render it as HTML.
- GitHub Pages can't set response headers. Use a CSP `<meta>` tag, keep inline scripts minimal, and self-host Pagefind and fonts.
- **Accessibility:** keyboard-navigable filters and drawer, visible focus, labels, `aria-live` for the result count, zero serious or critical axe violations.

---

## 14. Hosting, placeholders and deployment
- **Placeholders:** `src/config/site.ts` holds every placeholder (owner, repo, siteUrl, basePath, customDomain: null, contact emails, pillar contacts, alerts provider, assist provider, report-problem URL, mainSiteUrl `https://www.mynamsa.org`), each marked `// PLACEHOLDER: <id>` to match a row in PLACEHOLDERS.md. `npm run placeholders` lists the ones still open.
- **Default host:** a GitHub Pages project site, `https://<owner>.github.io/namsa-site/`. Hub URLs then look like `…/namsa-site/resources/…`.
- **Publishing (M6), only after Revnn says yes (§18) and only if `gh auth status` shows a signed-in account:**
  1. `gh repo create <owner>/namsa-site --public --source . --push`
  2. `gh api -X POST repos/<owner>/namsa-site/pages -f build_type=workflow`
  3. `gh api -X PUT repos/<owner>/namsa-site/actions/permissions/workflow -f default_workflow_permissions=read -F can_approve_pull_request_reviews=true` (jobs ask for write access individually)
  4. `gh workflow run deploy.yml`, then run `check-programs.yml` and `watch-policy.yml` once.
  If the answer is no, or gh isn't signed in, skip all of this. Everything works locally (`npm run dev`, `npm run build && npm run preview`, the `--dry-run` pipeline), and "Publish to GitHub" stays open in PLACEHOLDERS.md.
- **`deploy.yml`:** checkout → setup-node (LTS) → `npm ci` → `npm run build` (Astro + Pagefind) → `actions/upload-pages-artifact` → `actions/deploy-pages`, with permissions `pages: write` and `id-token: write`.
- **Custom domain later** (after the Wix move): add `public/CNAME`, set `basePath` to `/`, and create the DNS record wherever mynamsa.org's DNS lives. `/resources/…` paths match today's Wix Resources URL.

---

## 15. Testing
- **Unit (Vitest):**
  - the normaliser and evidence hash are stable across date and cookie-banner changes
  - sentence splitting
  - the classifier on real sentences (Gilman, Freeman-ASIA, SIT, IES, NSF REU and CSHL quotes from `data/seed/programs.seed.json` and the research) plus negations ("International students are not eligible") and conflicts
  - chrono parsing, including year inference
  - money parsing
  - the display rule
  - ICS output (parse with `ical.js`) and RSS validity
  - base-path link rewriting
  - Federal Register query building and type → status mapping
  - PR-body rendering
- **Rule eval (`npm run eval:rules`):** about 10 saved pages in `/fixtures` with expected labels (NSF REU students page, CSHL URP, Caltech SURF, Gilman eligibility, SIT scholarships, IES scholarships, a deadline page with no eligibility statement, a 404 page, a login wall, a JS shell). **Pass bar:** zero wrong `open` or `restricted` labels. `unclear` is acceptable.
- **E2E (Playwright, against the built site):**
  - pages render with last-verified dates and sources
  - filters work and `?p=` deep links open the drawer
  - drafts never render
  - all three display-rule states render from fixture state
  - ICS and RSS endpoints exist
  - the 404 page works
- axe shows zero serious or critical violations; lychee is clean or has documented exceptions; Lighthouse desktop and mobile scores ≥ 90 for performance and accessibility.

---

## 16. Build plan
The milestones are M0–M7 in PROGRESS.md. Build the content site first, so there's something usable early. Start the source-checker slices (M1.1 and M2.2) early and run them alongside the builders. The reviewer runs at the end of every milestone.

---

## 17. Acceptance criteria (Definition of Done)
1. `npm run dev` and `npm run build` work with **no accounts, keys or secrets**.
2. If Revnn approved publishing, the site is live on GitHub Pages and redeploys on push, on dispatch and daily. If not, `npm run preview` serves the same site and PLACEHOLDERS.md says why it isn't published.
3. The root placeholder, hub home, three pathway pages, the pages on sponsors, work at home and Malaysian offices, six guides, Subscribe, About, Updates and 404 render, with last-verified dates and sources. No inline `TODO(verify` remains.
4. The programs directory has search, the filters and sort in §8, and `?p=` deep links.
5. Every program card and policy item shows its source link and display-rule line, and every F-1 badge expands to a verbatim quote or says "Not stated".
6. The immigration banner is present, and no page accepts a personal immigration question.
7. Drafts and unpublished policy items never render (tested).
8. Unchanged evidence leads to a state-only commit plus a deploy dispatch; changed evidence leads to the rolling PR with diffs, quotes, flags and manual-check lists, validated before it's pushed (tested locally with `--fixtures --dry-run`).
9. The Federal Register watcher creates draft policy files; tracker changes become PR sections; the keepalive step exists.
10. The rule-eval pass bar is met, or the gap is documented.
11. The ICS and RSS feeds validate.
12. **No default code path calls a paid API or needs a secret** (reviewer confirms; `git grep` is clean).
13. Workflows use least-privilege permissions, and third-party actions are pinned to SHAs.
14. The axe and Lighthouse thresholds are met.
15. PLACEHOLDERS.md is accurate: every `// PLACEHOLDER:` in the code has a row, and `npm run placeholders` matches it.
16. `docs/reviewer-guide.md` and `docs/architecture.md` exist, and README.md has run and publish instructions.
17. PROGRESS.md is current, and the final Handoff log entry lists what's live, what's waiting on Revnn, and known issues.

---

## 18. The only question for Revnn
At M6, and only if `gh auth status` shows a signed-in account, ask once: **"May I create a public GitHub repo `<owner>/namsa-site` with your signed-in account, turn on GitHub Pages, and let Actions open pull requests? If not, everything stays local, and I'll leave publishing in PLACEHOLDERS.md."** If gh isn't signed in, don't ask; record the placeholder. Everything else: decide, log it, and keep going.

---

## 19. Facts as of 2026-12-21, and what still needs checking
- **Duration of status:** the DHS fixed-admission rule (published 2026-07-17, 91 FR 44976) was postponed on 2026-09-14 and **vacated on 2026-11-16** (*Presidents' Alliance v. DHS*, D. Mass., No. 1:26-cv-13799). D/S still applies; the government can still appeal.
- **CPT:** SEVP Broadcast Messages 2608-01 and 2608-02 (Aug 12 and 24, 2026) narrowed CPT, and a court **stayed both nationwide on 2026-11-17**.
- **OPT fees:** DHS **proposed** school-paid fees ($70,000 for the first recommendation, $30,000 for each later one) on 2026-10-08; comments closed 2026-11-09. Not in effect.
- **H-1B:** the wage-weighted lottery has been in effect since 2026-02-27. The $100,000 payment was vacated 2026-06-08, then extended by a September 2026 proclamation that was blocked 2026-09-30; per AIP (updated 2026-11-23) it isn't being collected. A $103,265 cap-petition fee was proposed 2026-08-25.
- **Visas:** the F-1 visa fee is $185 (State Department fee page, 2026-12-21), and the Visa Integrity Fee isn't on that page yet. Applicants should interview in their country of nationality or residence (travel.state.gov, last updated 2026-07-15), and most need an in-person interview.
- **Travel ban:** the Dec 2025 proclamation covers 39 countries; Malaysia isn't listed.
- **GitHub:** standard runners are free on public repos, and scheduled workflows in public repos are disabled after 60 days without activity.
- **Open checks** are listed in each content file's `verify:` frontmatter, as `needsVerification` in `data/policy-items.seed.json`, as `"verify": true` in `data/links.seed.json` and `data/sources.seed.json`, and as `officialUrl: null` in `data/programs.seed.json`.

---

## 20. Upgrade paths (optional, later)
Each sits behind an adapter or a `site.ts` flag that defaults to off. Turning one on is a PLACEHOLDERS.md row, not a rewrite.

| Need | Free or open-source option | What it needs |
|---|---|---|
| Custom domain | GitHub Pages custom domain | DNS access wherever mynamsa.org lives after Wix |
| Email alerts | A free-tier newsletter service fed by the weekly digest, or NAMSA's Gmail over SMTP (Nodemailer) | An account, a secret in GitHub Actions, and a privacy notice; double opt-in |
| Editing without Git | An open-source Git-based CMS (e.g. Decap CMS or Pages CMS) | OAuth or GitHub App setup |
| Report a problem without a GitHub account | A Google Form owned by NAMSA | NAMSA's Google account |
| Tough-to-crawl pages | Apify's free plan (try the Cal Hacks code) | An account and a token |
| LLM help on unclear items | A local open-source model through Ollama on a volunteer's computer, or the Claude API if NAMSA gets credits or Claude for Nonprofits | A computer that can run it, or a key |
| Real-time data or student logins | Convex free plan (from the Cal Hacks toolkit) | An account |
| More NAMSA pages (About, Team, Events, Newsletter) | New Astro content collections in this repo | The content from Wix |
| WhatsApp alerts | Paste the weekly digest into a WhatsApp Channel now; automate later | WhatsApp Business setup |
