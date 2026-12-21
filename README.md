# NAMSA Resource Hub: Claude Code handoff (v2, free-first)

Everything a Claude Code session needs to build the NAMSA Resource Hub end to end, with **no manual setup, no paid APIs and no Wix dependency.** v2 replaces the first draft, which used Convex, the Claude API, Azure and Wix DNS.

## How v2 works
- **It runs entirely on GitHub's free tier.** The site is static (Astro) on GitHub Pages. Scheduled checks run in GitHub Actions, which is free and unlimited for public repositories. The "database" is JSON files in the repo.
- **It costs $0 to run.** No API keys, no paid services. Page checks are rule-based: the checker keeps the sentences about deadlines, costs and who can apply, and quotes them word for word. The Federal Register feed is free and needs no key. Building it uses your Claude Code plan; running it costs nothing.
- **Pull requests are the review queue.** When a program page changes, a bot opens a pull request with the before/after and the quoted sentences, and merging it is your approval. Until then, the site says the program's page changed and an update is pending review.
- **Alerts don't need accounts:** calendar feeds for deadlines, RSS for updates, and a weekly digest you can paste into WhatsApp, Instagram or the newsletter. Email alerts are a placeholder for later.
- **It's ready for life after Wix.** The hub lives at `/resources/`, the same path as today's Wix Resources page, inside a repo designed to grow into NAMSA's whole site.

## Placeholders instead of manual work
`PLACEHOLDERS.md` lists every account, contact, domain and decision that's waiting on someone, with the stand-in value used now and how to swap it later. Claude Code never stops to wait on them. Run `npm run placeholders` at any time to see what's still open.

## How to run it
1. Unzip, `cd` into the folder and run `git init`.
2. Optional: rename `.claude/settings.example.json` to `.claude/settings.json` to pre-approve routine commands (npm scripts, git add/commit).
3. Start Claude Code in the folder and paste:
   > Read CLAUDE.md, HANDOFF.md, PROGRESS.md and PLACEHOLDERS.md, then build the NAMSA Resource Hub end to end. Use placeholders for anything that needs an account or a manual step.
4. **The only question you'll get** (HANDOFF §18), and only if your GitHub CLI is already signed in: *"May I create a public repo `<you>/namsa-site`, turn on GitHub Pages, and let Actions open pull requests?"* Say yes and it goes live; say no and everything stays on your computer until you're ready.
5. Whenever you have time, review the bot's first pull requests (`bot/programs`, `bot/policy`). Merging them is what makes programs and policy items public.

## What's inside

| Path | What it is |
|---|---|
| `HANDOFF.md` | The build spec: architecture, data model, pipeline, pages, deployment, acceptance criteria |
| `CLAUDE.md` | Short rules Claude Code loads automatically |
| `PROGRESS.md` | Task board (M0–M7), decisions and handoff log |
| `PLACEHOLDERS.md` | Everything waiting on a person or account, and how to swap it later |
| `.claude/agents/` | Subagents: `module-builder` (Sonnet), `source-checker` (Haiku), `reviewer` (Opus) |
| `src/content/pages/` | Page copy: placeholder root, hub home, six pathways, Immigration & Status plus six guides, Subscribe, About |
| `docs/editor-notes.md` | Notes for you, not for the site |
| `data/seed/` | 48 seed programs, 11 policy-tracker items, 16 watched sources, the official-links directory, NAMSA brand tokens |

## Upgrading later (all optional)
Custom domain, email alerts, an editing UI for non-technical volunteers, LLM help (a local open-source model, or the Claude API if NAMSA gets credits), Apify for hard-to-crawl pages, and Convex for real-time features are each one switch or adapter away. See HANDOFF §20.
