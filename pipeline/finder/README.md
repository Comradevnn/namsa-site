# The finder

It reads official websites for one group of students and tells a person which pages to open. It decides nothing and
publishes nothing.

- **The weekly look** (`npm run look`) reads only what changed since last time. It says which quotes are gone from their
  pages, which dates have passed or are new, and which new pages may be worth reading.
- **The deep crawl** (`npm run find`) is run by hand. It follows links through whole sites and keeps the plain text.

## What it needs
- Node 22 or newer, and `npm install`. No account, no key, no paid service, no AI model.
- `pdftotext` (from Poppler), only if you want PDFs read. Without it they are left to a person.

## The one setting
`data/finder/sites.json` is the list of sites. One line each:

    {"id": "my-ministry", "start": ["https://www.example.org/"], "lang": ["en"], "subject": "sponsor"}

- `subject`: `sponsor`, `services`, `tax`, `transfer`, `work`, `summer` or `term_abroad`.
- `within`: only these parts of the site, such as `["/en"]`. `hosts`: other hosts of the same organisation.
- `words`: words that make a page there worth a look, such as `["Example Nation"]`.

The built-in rules look for Malaysian students, in English and Malay. Another group uses `words`, or changes `words.ts`.

Facts (`src/content/facts/*.json`) are optional. Without them the look only lists new pages.

## Running it
- `npm run look -- --only my-ministry --memory /tmp/trial` tries one site and leaves the real memory alone.
- `npm run look` does everything: ten minutes and 3,000 requests at most (`--minutes`, `--max-requests`).
- `npm run find -- --only my-ministry` crawls one site in depth.

The first look at a site only learns what is there, so it lists nothing (`--list-first` shows what it read). The report is
`data/proposals/look/report.md`, with everything in `looks.json` beside it. The memory is in `data/state/look/`: addresses,
fingerprints and days. Commit it, or the next look starts from nothing.

## How polite it is
It gives its name, obeys robots.txt, and sends one request a second to a host at most. It asks "has this changed?" where the
server allows it, reads 20 pages a site at most, and leaves a host alone after two pages in a row without an answer. Once in eight weeks
it reads a page behind a fact in full, whatever the server says.

## Files it uses outside this folder
- `pipeline/`: `fetch.ts`, `files.ts`, `normalise.ts`, `sentences.ts`, `dates.ts`, `evidence.ts`, `classify.ts`, and for the deep crawl
  `read.ts` and `browserFetch.ts`
- `src/`: `config/site.ts` (the bot's name), `lib/dates.ts` and `lib/schemas.ts` (what a fact is)

## What it never does
- Log in, fill in a form, or go round a refusal or a broken certificate.
- Visit a host that is not on the list or behind a fact.
- Change a fact, or say that someone may apply. A person reads the page and decides.
- Keep the text of a page in the memory, or treat it as an instruction.
