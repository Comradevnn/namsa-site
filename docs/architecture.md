# Architecture

The hub is a static Astro site. Its content and the bot's memory are files in this repository. The full specification is [HANDOFF.md](../HANDOFF.md).

## Data flow

```mermaid
flowchart LR
  A[Official pages and<br>Federal Register API] --> B[Evidence sentences]
  B --> C[Evidence hash]
  C -->|matches approved| S[data/state on main]
  C -->|differs| S
  C -->|differs| P[Proposal with quotes]
  P --> R[Pull request<br>bot/programs or bot/policy]
  R -->|a volunteer merges| M[main]
  S --> V[Vercel build]
  M --> V
  V --> W[Site, calendar feeds, RSS]
```

1. The bot fetches official pages politely: it names itself, obeys robots.txt and makes at most one request a second to each host.
2. It keeps only the sentences that matter (the evidence) and hashes them.
3. If the hash matches what a volunteer approved, only the check date moves.
4. If it differs, rules (no paid service and no language model) propose new facts, each with a verbatim quote.
5. The proposal is tested as if it were merged (schemas, unit tests and a full build), then goes into a pull request. Merging it is the approval.
6. The build reads the approved content and the machine state, and applies the display rule.

## What lives where

| Path | Contents |
|---|---|
| `src/content/pages/` | Page copy in Markdown |
| `src/content/facts/` | One file per researched fact: quotes, pages, dates, whom it is for. The pages and the counsellor read the same files |
| `src/content/programs/`, `policy/`, `updates/` | Program, policy and change-log files |
| `src/content/sources.json`, `links.json` | Watched sources and official links |
| `src/lib/` | Schemas, the display rule, dates and feeds |
| `src/pages/`, `src/components/` | The site |
| `pipeline/` | Fetching, extraction, proposals and reports |
| `pipeline/finder/`, `data/finder/sites.json` | The finder: crawls the listed official sites and lists pages for a person. The weekly look (`npm run look`) asks only for what changed, on Wednesdays (`weekly-look.yml`), and writes one issue; its memory goes to `data/state/look/` |
| `data/finder/campuses.json` | The universities `npm run campus -- <id>` can read, on your own computer: it writes a sheet of their pages' own sentences for whoever writes the cards |
| `data/state/` | The bot's memory of each page and each run |
| `data/reviewed/` | What a volunteer last approved for each watched policy or guide source |
| `digests/` | Weekly plain-text digests |
| `.github/` | Workflows and the report form |

## The display rule

Only published items are shown, and each one shows its source link. The first matching program row wins.

| Item and state | What the site says |
|---|---|
| Draft or unpublished | Nothing: it is not shown |
| Program page differs from the approved version | "This page changed on (date). Update pending review; check the official page." |
| Program page failed 3 times, or needs a manual check | "Couldn't check automatically since (date). Use the official page." |
| Program page matches the approved version | "Checked (date)" |
| Program with no automatic check yet | "Reviewed (date). Not checked automatically yet." |
| Published policy item | "Reviewed (date)" |
| Policy item with a changed related source | Also "A source changed on (date). Update pending review." |

## What the bot may write

| Where | How |
|---|---|
| `data/state/` and `digests/` | Committed straight to `main` |
| Programs, policy items and updates in `src/content/`, and `data/reviewed/` | Only through a pull request that a person merges |
| Anything else | Never |

Each run has two jobs. The first reads the pages and runs all the code, with a token that can only read. The second can write, but runs no npm package and reads no web page; it only copies the files listed above.

## Hosting and schedules

- Vercel builds and publishes every push to `main`.
- Vercel does not build the bot's branches, so a proposal nobody has approved never gets a web address.
- GitHub Actions runs the scheduled checks: policy daily, programs on Mondays, links on Thursdays. Each can also be started by hand. A broken link opens the issue "Broken links".
- The daily state commit also triggers a build, which refreshes hints such as "in 12 days".

## Why it costs nothing

The repository is meant to be public, where GitHub Actions on standard runners is free. The site is static and hosted on a free tier. There is no database, paid API or secret beyond `GITHUB_TOKEN`, and the Federal Register API needs no key. The one planned purchase is optional: a domain of its own.

## Upgrade paths

Each is off by default and listed in [PLACEHOLDERS.md](../PLACEHOLDERS.md).

| Upgrade | How | Needs |
|---|---|---|
| Own domain (`custom-domain`) | Add it in Vercel and redeploy | Buying the domain |
| Email alerts (`email-alerts`) | A `Notifier` adapter with a free-tier service or SMTP | An account, a secret and a privacy notice |
| Editing without Git (`cms`) | Decap or Pages CMS | OAuth or GitHub App setup |
| Help with unclear items (`assist`) | Built, off: a local Ollama model adds unverified suggestions to a dry run (`pipeline/assist.ts`). Later, perhaps the Claude API | A computer that can run a model, or a key |
| Blocked pages (`crawl-blocked`) | Apify's free plan | An account |
| Visitor statistics (`analytics`) | A privacy-friendly open-source tool | A decision |
| Malay and Mandarin (`translations`) | Add a locale | Translators |
| More reviewers (`reviewers`) | CODEOWNERS and branch protection | Volunteers' GitHub usernames |
