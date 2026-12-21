# PROGRESS: NAMSA Resource Hub (v2, free-first)

Shared task board, decisions and handoff log for every Claude Code (or Cursor) session on this repo.
Legend: `[ ]` todo · `[~] claimed: <agent> <date>` · `[x] done (<commit>)` · `[!] blocked: <reason>`. Section signs (§) point to HANDOFF.md. Nothing here should ever be blocked on a person: use PLACEHOLDERS.md.

## Pending question for Revnn
_(none; the only planned question is HANDOFF §18, at M6)_

## Milestones

### M0: Scaffold and guardrails
- [x] M0.1 Init Astro (TypeScript strict), ESLint, Prettier, Vitest, Playwright and axe; `npm run check` / `e2e`; `ci.yml` for human PRs (§13: least-privilege permissions, pinned actions)
- [x] M0.2 Move the inputs: `content/site/**` → `src/content/pages/**`, `content/editor-notes.md` → `docs/editor-notes.md`, `data/*.json` → `data/seed/` (§12)
- [x] M0.3 Content collections with zod schemas for pages, programs, policy, updates, links and sources (§6); the prod-build guard on inline `TODO(verify` (§12) (ddf53ff)
- [x] M0.4 `src/config/site.ts` with every placeholder from PLACEHOLDERS.md; `npm run placeholders`; base-path helper and rehype link-prefix plugin (§8, §14) (e6b63c4)

### M1: Content site
- [x] M1.1 source-checker pass in parallel slices over every `verify:` item and inline `TODO(verify` in the pages, plus every `"verify": true` link in `data/seed/links.seed.json`. Apply fixes and log outcomes in `docs/editor-notes.md` (146dff5, 03e151f)
- [x] M1.1b One look at 6 to 8 popular resource sites (student, funding and clear-information sites), ideas only, recorded in the Decisions log
- [x] M1.2 Design system built around the NAMSA logo (only the logo is fixed; `PRODUCT.md`, HANDOFF §11); layouts; header (logo downloaded to `/public/brand/`, Pagefind search, nav with mynamsa.org links); footer (§8, §11) (f75c95e; search page and Pagefind wiring in M1.7)
- [x] M1.3 Root placeholder `/` and hub home `/resources/` (static parts) (a30dfa9; shared date helpers, Markdown section helpers, header nav fallback, component render tests)
- [x] M1.4 Six pathway pages (ae1437e; "Programs in this pathway" comes with M2.5)
- [x] M1.4b (4146fab) Summer Programs and Undergraduate Research read as options for students at any US school: what anyone can apply to comes first, what is for community college students only is labelled so. Every program named is confirmed at its official page; nothing is added that is not.
- [x] M1.5 Immigration landing (banner, guide cards, links directory) and six guides (1995e19; shared reading layout `DocLayout` with contents, checked state and sources; callouts)
- [x] M1.6 About (`#bot`, privacy, report a problem), Subscribe (static parts), 404, sitemap, robots.txt, meta/OG (f94d519; `{#id}` heading ids)
- [x] M1.7 Pagefind; a11y and Lighthouse pass; **reviewer** pass on M0–M1 (Pagefind 4363583, `DESIGN.md` e57aaf7; the reviewer found no blockers, and its should-fix items and nits are fixed in db37f9c; Lighthouse at desktop: 100 for accessibility, best practices and SEO on the hub home, a guide and About)

### M2: Data and live UI
- [x] M2.1 `npm run seed` (drafts only; §12) (c0f282d)
- [x] M2.2 source-checker in parallel slices: resolve every `officialUrl: null` from `findHint`; verify policy items with `needsVerification`; verify `sources.seed.json` URLs; record evidence in the seed files (official URLs a635b9a, DSO wording 74cf0e1, sources 5a23194, policy items 6424960; 4 statuses confirmed at the Federal Register, 6 set to `unclear` and listed for a manual check, 1 confirmed earlier)
- [x] M2.3 Display rule and EligibilityBadge, reading `data/state/checks.json` (§6) (`src/lib/display-rule.ts`, `src/lib/state.ts`, `EligibilityBadge.astro`; 24 rule tests, 4 render tests; 4df30de)
- [x] M2.4 Programs directory: rendered list, filter island, sort, `?p=` drawer, CPT hint (§8) (month-grouped list, filter column, `<dialog>` drawer with anchor fallback, `npm run dev:fixtures` for the filled layout; 44 new unit and render tests, 10 new e2e tests; 21e5ca6)
- [x] M2.5 Live program lists on pathway pages (left out when empty); hub-home "next 60 days" and "what changed" (`loadLive()` in `src/lib/live-data.ts` is the one source of approved data for every page and feed)
- [x] M2.6 Policy tracker (PolicyCard, StatusChip) and teaser; Updates page and both RSS feeds
- [x] M2.7 ICS feeds (all, per pillar, per program), "Add to calendar", Subscribe page (§10)
- [ ] M2.8 **reviewer** pass on M2

### M3: Pipeline (deterministic, local first)
- [ ] M3.1 Fetch: robots, user agent, timeouts, per-host politeness, concurrency; Playwright browser fetch for flagged sources; blocked and JS handling (§7.2)
- [ ] M3.2 Normalise, sentences (`Intl.Segmenter`) and evidence with hash (§7.3)
- [ ] M3.3 Classifier for F-1 labels with negation and conflict handling; chrono dates with year inference; money; status (§7.4)
- [ ] M3.4 Propose and report: field diffs, draft updates entries, PR body, manual-check and guide-source sections; zod validation before push (§7.5)
- [ ] M3.5 Federal Register watcher and tracker-page diffs (§7.6)
- [ ] M3.6 `/fixtures` (about 10 pages) and `npm run eval:rules`, meeting the pass bar (§15)
- [ ] M3.7 CLI: `check:programs`, `watch:policy`, `--dry-run`, `--fixtures`; digest writer (§10); `new:program`
- [ ] M3.8 **reviewer** pass on M3

### M4: Workflows
- [ ] M4.1 `check-programs.yml`: state-only commit and deploy dispatch, or a rolling PR via `peter-evans/create-pull-request` on `bot/programs`, with an issue fallback (§4, §7.5)
- [ ] M4.2 `watch-policy.yml`: Federal Register and trackers, rolling PR `bot/policy`, monthly keepalive (§7.6)
- [ ] M4.3 `links.yml`: lychee, then open or update a "Broken links" issue (§7.7)
- [ ] M4.4 `deploy.yml`: Pages deploy on push, dispatch and daily (§14)
- [ ] M4.5 Permissions audit, actions pinned to SHAs, job summaries and `runs.json` (§7.9, §13)

### M5: Review tooling and docs
- [ ] M5.1 `docs/reviewer-guide.md` (§9) and `src/content/programs/_template.json`
- [ ] M5.2 `.github/ISSUE_TEMPLATE/report-problem.yml` (with a warning not to include personal immigration details)
- [ ] M5.3 `docs/architecture.md` (diagram, data flow, upgrade paths); bring PLACEHOLDERS.md and `npm run placeholders` into sync

### M6: Publish (only with Revnn's OK, §18)
- [ ] M6.1 Run `gh auth status`. If signed in, ask the §18 question. If not, record the `publish` placeholder and skip to M7
- [ ] M6.2 Create the repo, enable Pages, set the Actions PR permission (§14)
- [ ] M6.3 First deploy; first `check-programs` and `watch-policy` runs, giving the first `bot/programs` and `bot/policy` PRs; smoke-test on a PC, then on a phone

### M7: Verify and hand back
- [ ] M7.1 Link check; a source-checker spot-checks 10 random facts against their sources
- [ ] M7.2 **reviewer** pass against all of §17; fix the findings
- [ ] M7.3 Update README run and publish instructions; final Handoff log entry (what's live or local, what's waiting on Revnn, known issues)
- [ ] M7.4 Stretch: local-only `ollama` assist adapter (§7.8)

## Needs Revnn (none of it blocks the build)
- [ ] Say yes or no to publishing (HANDOFF §18), when asked
- [ ] Review and merge the first `bot/programs` and `bot/policy` PRs. Until then, the trackers show empty states
- [ ] Everything else is in PLACEHOLDERS.md

## Decisions log
- 2026-12-21: **v2, free-first and Wix-independent.** Astro static site on GitHub Pages; GitHub Actions for schedules; JSON files as the database; pull requests as the review queue; deterministic extraction (no paid APIs); the keyless Federal Register API; lychee; ICS and RSS instead of email. Replaces v1 (Convex, Claude API, Azure SWA, Resend), which moves to the optional upgrades in HANDOFF §20.
- 2026-12-21: **The hub lives at `/resources/`,** matching today's Wix Resources URL and leaving room for NAMSA's main site in the same repo. Repo name `namsa-site` (placeholder).
- 2026-12-21: **Honest freshness:** "Checked <date>" only shows while the page evidence matches what a volunteer approved; otherwise the site says an update is pending or the page couldn't be checked (HANDOFF §6).
- 2026-12-21: **F-1 labels:** open / restricted / check_with_program / unclear, each with a verbatim quote and a source link.
- 2026-12-21: **Seeds import as drafts.** On the first run, the bot proposes publishing only high-confidence items; merging is the approval.
- 2026-12-21: **Freshness cadence:** immigration pages every 90 days, pillar pages every 180; programs weekly, policy sources daily.
- 2026-12-21: **Contacts** stay "To be announced"; **essays** stay generic; **immigration** is guides, links and a tracker with no Q&A, ever.
- 2026-12-21: **No account name in tracked files.** The repo owner and site URL default to the placeholder `OWNER` (`https://OWNER.github.io/namsa-site/`). Builds on GitHub Actions take the real owner and repo from `GITHUB_REPOSITORY` (or `SITE_URL` / `BASE_PATH` when set), so publishing needs no code change. `// PLACEHOLDER: github-owner`, `site-url`.
- 2026-12-21: **Logo** downloaded once from the mynamsa.org theme into `public/brand/namsa-horizontal.png` (1444×371 PNG); a smaller derived copy is generated for the header.
- 2026-12-21: **Tool versions** are newer than the spec was written against: Astro 7.5, zod 4.6 (the same instance Astro uses, so `src/lib/schemas.ts` imports plain `zod`), Vitest 5, ESLint 10 flat config, TypeScript 6 (`@astrojs/check` doesn't accept 7 yet).
- 2026-12-21: **Added `@eslint/js`** (ESLint's own recommended-rules package, the official companion of `eslint`) so the lint config can use `js.configs.recommended`. Playwright's Chromium comes from `npx playwright install chromium`; CI installs it the same way.
- 2026-12-21: **Ports:** Playwright serves the built site on `127.0.0.1:4331`; dev servers use 4330–4339.
- 2026-12-21: **Markdown runs on Astro's `unified` processor.** Astro 7 renders Markdown with Sätteri by default and only accepts rehype plugins through `@astrojs/markdown-remark` (Astro's own optional peer package), so it was added for the base-path rehype plugin (HANDOFF §8).
- 2026-12-21: **Placeholders** live in `src/config/site.ts`, one `// PLACEHOLDER: <id>` per PLACEHOLDERS.md row; a unit test fails if the code and the table drift apart.
- 2026-12-21: **Published policy items must send students to their DSO:** the policy schema rejects `published: true` when `whatToDo` doesn't mention the DSO. Four seed items need their `whatToDo` reworded before they can be published (M2.2).
- 2026-12-21 (Revnn): **PC first.** Pages are designed at 1440 and 1280 wide, then adapted down to 375 with nothing lost.
- 2026-12-21 (Revnn): **The site is hosted on Vercel, at `namsa.dev` once that domain is bought.** This replaces GitHub Pages in HANDOFF §14 (M4.4 becomes the Vercel project; `vercel.json` holds the build and headers). GitHub Actions still runs the scheduled checks. `npm run build` with `VERCEL=1` builds for the root of the domain; without it the site keeps the `/namsa-site/` base the tests use. Search engines are asked not to list it until launch.
- 2026-12-21 (Revnn): **Students already in the US come first,** at any school and in any year. Transfer, summer and research options are for all of them; a program for community college students only says so.
- 2026-12-21 (Revnn): **Success is a program and its deadline.** A visit should most often end with a program the student can apply to and its deadline in their calendar.
- 2026-12-21 (Revnn): **Only the logo stays** from today's brand. Colours, type and layout are new; `data/seed/brand.json` is kept for reference.
- 2026-12-21 (Revnn): **Impeccable is set up** for design work, with `PRODUCT.md` as the product truth and `DESIGN.md` (written when M1 closes) for the visual decisions.
- 2026-12-21: **Design direction: the exercise book.** The hub reads like a Malaysian exercise book (buku latihan) kept for the student: paper ground, ruled-blue hairlines, ballpoint-blue values and dates, the logo's green as the cover colour (footer, primary actions), and the signature "nameplate" fact plate (`FactPlate`) for a program's key facts. Chosen with Impeccable's new-work flow; the direction contract is in `.impeccable/surfaces/`. Plain CSS custom properties (`src/styles/tokens.css`), no Tailwind.
- 2026-12-21: **Type: Atkinson Hyperlegible Next and Mono** (OFL, self-hosted through `@fontsource-variable/*`, the same Fontsource mechanism §11 names), chosen for legibility for readers with English as a second language. Mono is used only for dates and data in columns.
- 2026-12-21: **Header has two tiers at every width from 768 up** (logo, hub name and search; then the nav), so seven links never squeeze; under 768 the nav sits in a no-JS `<details>` menu. Search is a plain GET form to `/resources/search/`; M1.7 adds that page with Pagefind.
- 2026-12-21: **Ideas from other sites** (looked at once, nothing copied): one fact strip (eligibility, deadline, who it is for, official link) on every program card and the drawer; quick pillar chips and a result count above the programs filters; guides with contents beside the text and plain-heading sections; "last checked" plus "report a wrong detail" at the end of guides, the drawer and policy items; a dated "what changed" strip on the hub home.
- 2026-12-21: **Seeds import with nothing taken on trust.** `npm run seed` writes every program as a draft with `f1: unclear` and no quote, deadline, cost or stipend: the seed has no verbatim quotes with source links, so the first bot run proposes them from the official pages. Research text and the expected label stay in `seedMeta` (never rendered). The schema needs a summary, so drafts carry "<name>, run by <org>." until a reviewer writes one. 18 programs with no official URL are left out until M2.2 resolves them from `findHint`. Files a volunteer approved are never overwritten.
- 2026-12-21: **Heading ids in content:** a heading may end with ` {#id}` (as in About's `#bot` and `#report`); a small rehype plugin turns it into the heading's id. The sitemap comes from `@astrojs/sitemap` (already a dependency) and leaves out the 404 page.
- 2026-12-21: **DESIGN.md is written from the built pages** (Impeccable's `document` step) with its sidecar `.impeccable/design.json`; North Star "The Exercise Book Kept for You". Its questions round was answered in the session, as nobody was there to answer: descriptive colour names and named rules chosen from the direction already logged. Sizes and radii off the documented scale were brought onto it.
- 2026-12-21: **Policy statements in the guides carry a date** ("As of Dec 21, 2026"), and a court action or status not confirmed at an official source is taken out rather than attributed to a tracker; the policy tracker carries the detail once an item is confirmed and approved.
- 2026-12-21: **Editor comments never ship.** Notes and `PLACEHOLDER` markers in Markdown are HTML comments; a rehype plugin (`src/lib/rehype-strip-comments.ts`, last in the chain) removes them from built pages.
- 2026-12-21: **Favicon:** a small SVG exercise-book cover (cover green, a paper nameplate with two pen-blue lines) in `public/favicon.svg`, drawn for the hub; the logo stays the brand mark everywhere else.
- 2026-12-21: **Display rule precedence** (HANDOFF §6 leaves it open): a changed page ("This page changed on …") outranks a failing fetch ("Couldn't check automatically since …"), which outranks "Checked …", so a stale match never reads as checked. A published program with no automatic check yet shows only "Reviewed <verifiedAt>. Not checked automatically yet." A failing page that never fetched OK is dated by its volunteer review.
- 2026-12-21: **Watched sources in machine state:** guide sources are keyed `guide:<source id>`, the others `policy:<source id>` (`sourceCheckKey` in `src/lib/display-rule.ts`; the pipeline uses the same helper). A policy item is flagged "A source changed on <date>" when its own key or any source naming it (or `*`) has `pendingSince`; the earliest date shows.
- 2026-12-21: **Programs directory layout** (Impeccable's surface round, chosen in the session as nobody was there to answer; the roll ran offline): programs are grouped under the month of their next deadline, each row's date in a mono column on the left, with the filters in a 280px column beside the results at PC width and in a "Filters" disclosure under 768px. The dealt lead (four columns by F-1 label) was set aside because it breaks the single next-deadline order §8 asks for. A name sort gives a flat A–Z list.
- 2026-12-21: **The `?p=<slug>` drawer degrades to an anchor.** Each row is `#p-<slug>` and carries its full facts in a native "All facts and quotes" disclosure; program links are `?p=<slug>#p-<slug>`, so without JavaScript the link lands on the row, and with it the facts open in a `<dialog>` drawer. The filter form is hidden until the script runs, so nobody sees dead controls.
- 2026-12-21: **Fixture mode for the filled directory:** `npm run dev:fixtures` (dev server only) shows eight fake programs on `example.edu`/`example.org` with a visible "Sample programs" note, so the filled layout can be seen and browser-tested while every real program is still a draft. A production build never reads the fixtures.

- 2026-12-21: **Short lists lead with what F-1 students may apply to.** The hub home's deadline panel leaves out programs only for US citizens or permanent residents but counts them in a line of its own ("2 other deadlines are for US citizens or permanent residents only"); pathway pages list them under their own heading, after the rest. The directory keeps everything in one deadline order.
- 2026-12-21: **Calendar SEQUENCE without a database:** the days from 2026-01-01 to a program's `verifiedAt`, so it rises whenever a volunteer approves a change. A title says "(US citizens / PRs only)" when that is the label, because a calendar shows little else.
- 2026-12-21: **Change-log entries about anything not published are dropped** (`selectUpdates`), so the Updates page and its feed never reveal a draft. A published policy item must have at least one official source (schema).
- 2026-12-21: **Policy status chips carry no good or bad colour:** filled for "In effect", dotted for "Unclear", outlined for the rest, each with an icon and words.
- 2026-12-21: **Browser tests can run as two halves side by side** (`E2E_PART=site`, `E2E_PART=fixtures`, each with its own `--output`); `npm run e2e` still runs both.

## Handoff log
- 2026-12-21: Claude (claude.ai, NAMSA Resource Hub project) wrote v1 of this handoff (Convex, Claude API, Azure).
- 2026-12-21: Claude rewrote it as **v2**: no manual setup, no paid APIs, no Wix dependency, and a placeholders registry. Inputs are unchanged: `content/site` (home, six pillars, immigration landing and six guides, about, subscribe) and `data/` (48 programs, 11 policy items, 16 watched sources, official links, brand tokens). **Next:** M0.1.
- 2026-12-21 (Claude Code): **Done:** M0.1–M0.4 and M1.1 (795aea4, 14075e0, e6b63c4, ddf53ff, 146dff5, 03e151f), plus the logo in `public/brand/`. The Astro 7 scaffold passes `npm run check` (astro check, ESLint, 34 unit tests, content validation) and `npm run e2e` (Playwright and axe, desktop and a 375px phone). Every `verify:` item, the inline TODO and every flagged link were checked at their official pages; unconfirmed claims were reworded or removed, citizenship limits are stated plainly, and the outcomes are in `docs/editor-notes.md`. **Next:** the pending design-direction update, then M1.2. **Known issues:** ecfr.gov, my.usembassy.gov, travel.state.gov, transferology.com and calstate.edu block bots (link-checker exclusions for M4.3); four policy seeds need `whatToDo` to mention the DSO before they can be published (M2.2); the Education Malaysia email and a Welfare & Advocacy address wait on a person (placeholders).
- 2026-12-21 (Claude Code): **Done:** Revnn's design changes (99626e8: PC first, students in the US first, only the logo stays, `PRODUCT.md`); M1.1b (a look at popular resource sites, ideas logged in the Decisions log); M1.2 (f75c95e): tokens, global CSS, icons, the `FactPlate` nameplate, header, footer and `BaseLayout`, in the exercise-book direction. `npm run check` (37 unit tests) and `npm run e2e` (14 tests at 1440, 1280, 1024, 768 and 375, axe clean) pass. **Next:** M1.3 (root placeholder and hub home), then M1.4 onward. **Known issues:** the header's nav sits in a `<details>` that uses `display: contents` and `::details-content` from 768px up; browsers without `::details-content` may hide the nav when the menu is closed, so give it a fallback before M1.7. Render tests for `FactPlate` and `Header` are skipped until `vitest.config.ts` uses Astro's `getViteConfig`. `DESIGN.md` and the finish review of the shell are due when M1 closes.
- 2026-12-21 (Claude Code): **Done:** M2.1 (c0f282d): `npm run seed` writes 30 draft programs (all `f1: unclear`, no quotes or deadlines), 11 unpublished policy items, `links.json` (9 categories) and `sources.json` (16); 18 programs wait for an official URL (M2.2); re-running changes nothing. **Unfinished:** shared date helpers (`src/lib/dates.ts`, tested), M1.3 (hub home, root page, header nav fallback, render tests) and M1.5 (the shared reading layout `DocLayout`, callouts, immigration landing and six guides) were built most of the way but not verified; that work was set aside whole and the next session continues from it. **Next:** finish and verify M1.3 and M1.5, then M1.4, M1.6, M2.2. **Known issues:** `vitest.config.ts` with `getViteConfig` fails `astro check` (`test` not in `UserConfig`); add `/// <reference types="vitest/config" />`.
- 2026-12-21 (Claude Code): **Done:** M1.3 hub home and root page (a30dfa9), M1.5 immigration landing and six guides on the shared reading layout (1995e19), M1.4 six pathway pages (ae1437e), M1.6 About, Subscribe, 404, sitemap, robots.txt and meta tags (f94d519), M1.4b summer and research copy for students at any US school (4146fab), Pagefind search (4363583), `DESIGN.md` (e57aaf7); M2.2 slices: 13 official URLs resolved and seeded as drafts, 5 left out with reasons (a635b9a), every policy item's next step sends students to the DSO (74cf0e1), the 16 watched sources checked (5a23194). `npm run check` (91 unit tests) and `npm run e2e` (108 tests) pass. **Next:** finish M1.7: the reviewer's six should-fix items (checked state on the hub home and root page; the "live list below" sentence; Study Abroad's third-country renewal wording; dating the policy-status sentences in two guides; `PLACEHOLDER` markers for contact details in the copy; the Gilman/Freeman-ASIA/FEA limit moved up), its nits, and a Lighthouse pass; then apply the policy-item check (M2.2) and start M2.3. **Known issues:** of the 11 policy items, 4 statuses were confirmed at an official source and 7 could not be (court orders seen only through trackers; travel.state.gov and my.usembassy.gov refuse automated requests), so they stay unpublished and need a manual check; federalregister.gov HTML pages redirect bots, while its API works.
- 2026-12-21 (Claude Code): **Done:** M1.7 (db37f9c): the M0–M1 review findings (checked state on the hub home and root page; policy statements in the guides dated, with court actions not confirmed at an official source taken out; Study Abroad's renewal wording and scholarship limit; placeholder markers and comment stripping; noindex for 404 and search; favicon), Lighthouse 100 for accessibility, best practices and SEO at desktop, Impeccable `detect` clean. M2.2 (6424960): the policy-item check applied (4 statuses confirmed at the Federal Register, 6 set to `unclear` for a manual check). M2.3 (4df30de): the display rule, the machine-state loader and `EligibilityBadge`. `npm run check` (126 unit tests) and `npm run e2e` (122 tests) pass. **Next:** M2.4 programs directory (PC first, filters beside results, `?p=` drawer), then M2.5–M2.8. **Known issues:** no program is published yet (all 30 are drafts), so the directory and program lists show empty states until the first bot PR is merged; 6 policy items need a manual check (court orders; travel.state.gov and my.usembassy.gov refuse automated requests); `ds-fixed-admission-rule`'s summary still describes the vacatur, which its `unclear` status and notes flag for the reviewer; the hub home's button to `/resources/programs/` waits for M2.4.
- 2026-12-21 (Claude Code): **Done:** M2.4 (21e5ca6): the programs directory at `/resources/programs/`: published programs that pass the display rule, grouped by the month of their next deadline, a filter column beside the results at PC width (a "Filters" disclosure under 1024px), a name sort, and a `<dialog>` drawer at `?p=<slug>` that falls back to the row's anchor and its "All facts and quotes" disclosure without JavaScript; the CPT hint; `npm run dev:fixtures` shows the filled layout with eight made-up programs on the dev server only. `npm run check` (170 unit tests) and `npm run e2e` (132 tests, including a fixtures project on the dev server) pass. **Next:** Impeccable `detect` on the filled directory (fixture mode), then M2.5 live lists on pathway pages and the hub home, M2.6 policy tracker, M2.7 ICS feeds and "Add to calendar", M2.8 reviewer. **Known issues:** no program is published yet, so the live directory shows its empty state; the fixture programs' dates are fixed in 2027 and drift into "No upcoming date listed" after that; `detect` has not yet run on the new page.
