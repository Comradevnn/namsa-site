/**
 * npm run find [-- --only <id,id>] [--max-pages <n>] [--minutes <n>] [--fresh] [--no-browser] [--propose-only]
 *
 * Reads the official sites in data/finder/sites.json, best link first, and writes the state, the page texts
 * and report.md to data/proposals/finder/ (never committed). Run again on the same day, it goes on where it
 * stopped; --fresh starts over. Then it compares the pages with the facts on the site and writes what a volunteer
 * should look at: files/ and pr-body.md. --propose-only does that from the pages already saved.
 */
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { botUserAgent } from "../../src/config/site";
import { isoDay } from "../../src/lib/dates";
import { browserPage } from "../browserFetch";
import { createFetcher } from "../fetch";
import { factSchema, type Fact } from "../../src/lib/schemas";
import { PATHS, writeFiles } from "../files";
import { crawl, fileStore, onlyListedHosts, type CrawlOptions } from "./crawl";
import { lenientFetch } from "./lenient";
import { pdfReader } from "./pdf";
import { proposeFacts, type ReadPage } from "./propose";
import { crawlReport } from "./report";
import { readSites, type Site } from "./sites";
import type { FinderPage } from "./types";

const FACTS = "src/content/facts";

function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

function readOptions() {
  try {
    const { values } = parseArgs({
      options: {
        only: { type: "string" },
        "max-pages": { type: "string" },
        minutes: { type: "string" },
        fresh: { type: "boolean" },
        "no-browser": { type: "boolean" },
        "propose-only": { type: "boolean" },
      },
    });
    return values;
  } catch (error) {
    return fail(`${(error as Error).message}\nUsage: npm run find -- [--only <id,id>] [--max-pages <n>] [--minutes <n>] [--fresh] [--no-browser] [--propose-only]`);
  }
}

function positive(name: string, value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fail(`--${name} needs a number above 0`);
}

function chosen(sites: Site[], only: string | undefined): Site[] {
  if (only === undefined) return sites;
  const ids = only.split(",").map((s) => s.trim());
  const unknown = ids.filter((id) => !sites.some((s) => s.id === id));
  if (unknown.length > 0) fail(`No such site: ${unknown.join(", ")}`);
  return sites.filter((s) => ids.includes(s.id));
}

const jsonIn = (dir: string): unknown[] =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith(".json"))
        .sort()
        .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as unknown)
    : [];

function writeProposal(sites: Site[], out: string): void {
  const pages = sites.flatMap((s) => jsonIn(join(out, "pages", s.id)).map((p): ReadPage => ({ ...(p as FinderPage), subject: s.subject })));
  const facts: Fact[] = jsonIn(FACTS).map((f) => factSchema.parse(f));
  const proposal = proposeFacts(pages, facts, { today: isoDay(new Date()) });
  rmSync(join(out, "files"), { recursive: true, force: true });
  writeFiles(join(out, "files"), proposal.files);
  writeFiles(out, { "pr-body.md": proposal.body });
  console.log(`${pages.length} pages: ${proposal.held.length} facts still stand, ${proposal.again.length} to look at again, ${proposal.drafts.length} new drafts, ${proposal.looks.length} worth a look.`);
}

async function main() {
  const args = readOptions();
  const options: CrawlOptions = { maxPages: positive("max-pages", args["max-pages"]), minutes: positive("minutes", args.minutes), fresh: args.fresh };
  const sites = chosen(readSites(), args.only);
  const out = join(PATHS.proposals, "finder");
  if (args["propose-only"]) return writeProposal(sites, out);
  const pdfText = await pdfReader();
  if (!pdfText) console.log("pdftotext is not installed: PDFs go to the open-by-hand list.");

  const results = await crawl(
    sites,
    {
      fetcher: createFetcher({ userAgent: botUserAgent, fetchImpl: onlyListedHosts(sites, lenientFetch()) }),
      store: fileStore(out),
      browser: args["no-browser"] ? undefined : (url) => browserPage(url, { userAgent: botUserAgent }),
      pdfText,
    },
    options,
  );
  writeFiles(out, { "report.md": crawlReport(results, isoDay(new Date())) });

  for (const r of results) console.log(`${r.id}: read ${r.read}, waiting ${r.waiting}, by hand ${r.byHand.length}${r.badStarts.length > 0 ? ", start page not read" : ""}`);
  writeProposal(sites, out);
  console.log(`Written to ${out.replaceAll("\\", "/")}/`);
}

await main();
