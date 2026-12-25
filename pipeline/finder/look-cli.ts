/**
 * npm run look [-- --only <id,id>] [--minutes <n>] [--max-requests <n>] [--memory <dir>] [--list-first]
 *
 * The weekly look. It remembers in data/state/look/ (or --memory, or LOOK_DIR) and writes report.md and looks.json to
 * data/proposals/look/. --only takes some sites, and the pages behind facts that lie on them. --list-first also lists
 * what a first look at a site finds.
 */
import { appendFileSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { botUserAgent } from "../../src/config/site";
import { isoDay } from "../../src/lib/dates";
import { factSchema, type Fact } from "../../src/lib/schemas";
import { createFetcher } from "../fetch";
import { PATHS, toJson, writeFiles } from "../files";
import { listedHosts, onlyListedHosts } from "./crawl";
import { lenientFetch } from "./lenient";
import { look } from "./look";
import { lookReport } from "./look-report";
import { fileMemory } from "./memory";
import { pdfReader } from "./pdf";
import { isInside, readSites } from "./sites";

const FACTS = "src/content/facts";
const MEMORY = "data/state/look";
const TIMEOUT_MS = 10_000;
const AT_ONCE = 10;
const SILENT_AFTER = 2;

function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

function readOptions() {
  try {
    return parseArgs({
      options: {
        only: { type: "string" },
        minutes: { type: "string", default: "10" },
        "max-requests": { type: "string", default: "3000" },
        memory: { type: "string" },
        "list-first": { type: "boolean" },
      },
    }).values;
  } catch (error) {
    return fail(`${(error as Error).message}\nUsage: npm run look -- [--only <id,id>] [--minutes <n>] [--max-requests <n>] [--memory <dir>] [--list-first]`);
  }
}

function positive(name: string, value: string): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fail(`--${name} needs a number above 0`);
}

function readFacts(): Fact[] {
  if (!existsSync(FACTS)) return [];
  const files = readdirSync(FACTS).filter((f) => f.endsWith(".json")).sort();
  return files.map((f) => factSchema.parse(JSON.parse(readFileSync(join(FACTS, f), "utf8"))));
}

async function main() {
  const args = readOptions();
  const deadline = Date.now() + positive("minutes", args.minutes) * 60_000;
  const maxRequests = positive("max-requests", args["max-requests"]);
  const all = readSites();
  const ids = args.only?.split(",").map((s) => s.trim());
  const unknown = ids?.filter((id) => !all.some((s) => s.id === id)) ?? [];
  if (unknown.length > 0) fail(`No such site: ${unknown.join(", ")}`);
  const sites = ids ? all.filter((s) => ids.includes(s.id)) : all;
  const facts = readFacts();

  const factUrls = facts.flatMap((f) => [...f.says, ...f.dates].map((s) => s.url));
  const hosts = [...all, { start: factUrls }];
  const fetcher = createFetcher({ userAgent: botUserAgent, fetchImpl: onlyListedHosts(hosts, lenientFetch()), timeoutMs: TIMEOUT_MS, concurrency: AT_ONCE, silentAfter: SILENT_AFTER });
  const pdfText = await pdfReader();
  if (!pdfText) console.log("pdftotext is not installed: PDFs are left to a person.");

  const { result, remember } = await look(
    facts,
    sites,
    fileMemory(args.memory ?? process.env.LOOK_DIR ?? MEMORY),
    { fetcher, isListed: listedHosts(hosts), pdfText, today: isoDay(new Date()), out: () => Date.now() >= deadline || fetcher.stats().requests >= maxRequests },
    { listFirst: args["list-first"], ...(ids ? { wanted: (url) => sites.some((s) => isInside(url, s)) } : {}) },
  );
  const { body, changed } = lookReport(result);
  const out = join(PATHS.proposals, "look");
  const looks = result.looks.map(({ site, page, fact, but }) => ({ site, url: page.finalUrl ?? page.url, title: page.title, quote: fact.quote, but: but.but, limits: fact.conditions ?? [] }));
  writeFiles(out, { "report.md": body, "looks.json": toJson({ ...result, looks }) });
  remember();
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
  console.log(`${changed ? "Something to look at" : "Nothing new"}: ${out.replaceAll("\\", "/")}/report.md`);
  console.log(body.trimEnd().split("\n").at(-1));
}

await main();
