# PLACEHOLDERS: everything that waits on a person, an account or a decision

The build never blocks on these. Each row has a stand-in value now and a short note on how to swap it later. In code, every placeholder is marked `// PLACEHOLDER: <id>` (mostly in `src/config/site.ts`), and `npm run placeholders` lists the ones still open. Claude Code keeps this file in sync with the code (HANDOFF §17.15).

| id | What it is | Stand-in now | How to swap it later | Needs |
|---|---|---|---|---|
| `publish` | Putting the site online | Hosting is Vercel (Revnn, 2026-12-21). `vercel.json` asks search engines not to list the site until launch | At launch, delete the `X-Robots-Tag` header from `vercel.json`. Set `publish: true` once the GitHub repo is public; the About page then links to the report form | Revnn's OK |
| `github-owner` | Who owns the repo | Revnn's personal GitHub account | Transfer the repo to a NAMSA GitHub organisation and reconnect it in Vercel; the build reads the new owner by itself | A NAMSA GitHub org |
| `site-url` | Public address | On Vercel: the project's own production domain, at the root (`src/config/site.ts` reads `VERCEL_PROJECT_PRODUCTION_URL`). Anywhere else: `https://<owner>.github.io/namsa-site/` | Set `SITE_URL` and `BASE_PATH`, which win over both. On GitHub, add the repository variable `SITE_URL` (Settings → Secrets and variables → Actions → Variables) so the bot names the site and the digest links to it | Nothing extra |
| `custom-domain` | The site's own domain | None yet; `namsa.dev` is the plan (Revnn, 2026-12-21) | Buy it, add it to the Vercel project under Settings → Domains, then redeploy; the site picks up the new address by itself | Revnn buys the domain |
| `root-home` | The `/` page | A simple "new home being built" page linking to mynamsa.org and the hub | Replace it with NAMSA's real home page when moving off Wix | NAMSA home-page content |
| `main-site-nav` | About, Team, Events, Newsletter | Header links out to mynamsa.org | Port those pages as Astro content collections | Content from Wix |
| `wix-link` | A link to the hub from mynamsa.org | None | Add it on the Wix Resources page, or skip it if Wix is retired first | Wix admin |
| `contact-email` | General contact | secretariat@mynamsa.org (on mynamsa.org's home and contact pages) | Who reads it, and how often | NAMSA decision |
| `welfare-contact` | Welfare & Advocacy contact on Getting help | secretariat@mynamsa.org | A dedicated address | Revnn |
| `pillar-contacts` | Three pathway points of contact | "To be announced" | Set `contact` in each page's frontmatter | Pillar reps' names |
| `education-malaysia-contacts` | Education Malaysia email and 24/7 hotline | Email copied from mynamsa.org/resources; the phone number is the Embassy's emergencies-only line (kln.gov.my, checked 2026-12-21) | Confirm with NAMSA or the Embassy, then delete this row | One confirmation |
| `reviewers` | Who approves bot PRs | Revnn only | Add a CODEOWNERS file and branch protection with more reviewers | Volunteers' GitHub usernames |
| `pr-permission` | Actions allowed to open PRs | Set by `gh api` at publish; if that fails, the bot opens an issue with a compare link | Settings → Actions → General → allow Actions to create pull requests | Repo admin |
| `email-alerts` | Email notifications | Off. Calendar feeds, RSS and the weekly digest cover alerts | Turn on a `Notifier` adapter: a free-tier newsletter service or NAMSA Gmail over SMTP (HANDOFF §20) | An account, a secret and a privacy notice |
| `report-problem` | How students report errors | GitHub issue form (`.github/ISSUE_TEMPLATE/report-problem.yml`) plus an email link. The About page shows the form link only when `publish` is true | A Google Form owned by NAMSA | NAMSA Google account |
| `cms` | Editing without Git | Edit JSON/Markdown on GitHub | An open-source Git-based CMS (Decap or Pages CMS) | OAuth or GitHub App setup |
| `assist` | LLM help on unclear items | `ASSIST_PROVIDER=none` | On a volunteer's own computer: install Ollama, pull a model, set `ASSIST_PROVIDER=ollama` and `ASSIST_MODEL=<model>`, then run `npm run check:programs -- --dry-run`. Its suggestions are marked unverified and never reach a file or a pull request (`pipeline/assist.ts`). The Claude API is a later option if NAMSA gets credits | A computer that can run a model, or a key |
| `crawl-blocked` | Pages the bot cannot read (blocked, robots.txt, or JavaScript only) | Listed under "Manual checks needed" in the bot's pull request and run summary; a published program then says it could not be checked | Try Apify's free plan (the Cal Hacks code) | An account |
| `analytics` | Visitor stats | None | A privacy-friendly, self-hosted open-source option, if NAMSA wants one | A decision |
| `translations` | Malay and Mandarin | English only; UI strings kept in one module | Add a locale | Translators |
| `essays` | Example transfer essays | Section stays generic | Add a contributor's essay with permission | Revnn's call |
