# NAMSA Resource Hub

A free website for Malaysian students in the United States: programs with their deadlines and who can apply, guides to F-1 rules, and a tracker of rule changes. It is made by and for the National Assembly of Malaysian Students in America (NAMSA).

The hub links to official sources and never answers questions about anyone's own immigration status. For that, students ask their DSO, the international student office at their school.

## How it works

- **The site is static.** Astro builds it from Markdown and JSON files in this repository. There is no database, no account and no tracking.
- **A bot reads the official pages.** It keeps the sentences about eligibility, deadlines and money, and quotes them word for word. It uses fixed rules, not a language model.
- **A volunteer approves every fact.** The bot opens a pull request; merging it is the approval. Until then, the site says when a page has changed and a review is pending.
- **It costs nothing to run.** It needs no API key, no secret and no paid service.

[docs/architecture.md](docs/architecture.md) has the diagram and the details.

## For volunteers

Start with [docs/reviewer-guide.md](docs/reviewer-guide.md): reviewing the bot's pull requests, editing a page and adding a program, all in the browser.

## Run it on a computer

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm ci
npm run dev          # the site, while you edit
npm run build        # the finished site, in dist/
npm run preview      # look at the finished site
```

| Command | What it does |
|---|---|
| `npm run dev:fixtures` | The site with made-up programs, to see full lists before anything is published |
| `npm run check` | Types, lint, unit tests and a check of every content file |
| `npx playwright install chromium`, then `npm run e2e` | Browser and accessibility tests on the built site |
| `npm run check:programs -- --dry-run` | Reads the program pages and prints the proposal, without changing anything |
| `npm run watch:policy -- --dry-run` | The same for the Federal Register and the policy pages |
| `npm run eval:rules` | How well the rules read the saved sample pages |
| `npm run new:program -- --slug <slug> --url <url> --pillar <pillar>` | Starts a draft program file |
| `npm run links` | Checks every link (needs [lychee](https://lychee.cli.rs)) |
| `npm run placeholders` | What still waits on a person or an account |

Add `--fixtures` to the two pipeline commands to use the saved pages instead of the internet.

## Publish it

1. **Host:** import the repository in Vercel. `vercel.json` holds the settings, and every push to `main` goes live. Any host for static files works too: build with `SITE_URL` and `BASE_PATH` set to the address.
2. **Let the bot open pull requests:** Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests". Without it, the bot opens an issue with a link instead.
3. **Tell the bot the site's address,** once it has a domain of its own: Settings → Secrets and variables → Actions → Variables, add `SITE_URL`. Until then it uses the Vercel address.
4. **Approve the first results:** the checks run on a schedule (policy daily, programs on Mondays, the weekly look at our sources on Wednesdays, links on Thursdays). To start one now: Actions → Check programs or Watch policy → Run workflow. Review and merge the two pull requests; until then the lists are empty.
5. **Launch:** remove the `X-Robots-Tag` header from `vercel.json` so search engines can list the site, and set `publish` to `true` in `src/config/site.ts`.

[PLACEHOLDERS.md](PLACEHOLDERS.md) lists every contact, account and decision that has a stand-in for now, and how to replace each one.

## The crawler

The bot calls itself `NAMSA-ResourceHub-Bot`. It obeys robots.txt, makes at most one request a second to a site, and reads each program page about once a week. To have a site left out or slowed down, email namsaofficial@gmail.com. <!-- PLACEHOLDER: contact-email -->

## What's inside

| Path | What it is |
|---|---|
| `src/content/` | Page copy, programs, policy items, updates, links and watched sources |
| `src/` | The site: pages, components, styles and the rules for what is shown |
| `pipeline/` | The bot |
| `data/`, `digests/` | The bot's memory, what volunteers last approved, and the weekly digests |
| `tests/`, `e2e/`, `fixtures/` | Unit tests, browser tests and saved sample pages |
| `docs/` | Reviewer guide, architecture, editor notes |
| `PRODUCT.md`, `DESIGN.md` | Who the hub is for, and how it looks |
| `HANDOFF.md`, `PROGRESS.md`, `CLAUDE.md` | The build spec, the task board with its decisions, and the rules for Claude Code sessions |
