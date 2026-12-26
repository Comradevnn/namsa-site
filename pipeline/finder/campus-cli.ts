/**
 * npm run campus -- <id> [<id> ...] [--minutes <n>] [--open] [--saved] [--no-browser]
 *
 * Reads one university's public pages and writes a sheet of their own sentences to data/proposals/campus/<id>/.
 * --open shows the sheet in the browser (Windows). --saved makes it again from the saved pages, without the web.
 */
import { execFile } from "node:child_process";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { botUserAgent } from "../../src/config/site";
import { isoDay } from "../../src/lib/dates";
import { browserPage } from "../browserFetch";
import { createFetcher } from "../fetch";
import { campusGate, LAST_MS, walkCampus } from "./campus-crawl";
import { pickCampuses, readCampuses, type Campus } from "./campus-list";
import { lastSheetPages, makeSheet, newsMarkdown, remakeSheet, sheetHtml, sheetMarkdown } from "./campus-sheet";
import { campusStore, type Sheet } from "./campus-store";
import { RULES } from "./campus-topics";
import { lenientFetch } from "./lenient";
import { pdfReader } from "./pdf";

const TIMEOUT_MS = 10_000;
const SILENT_AFTER = 3;

function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

function readOptions() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        minutes: { type: "string", default: "5" },
        open: { type: "boolean" },
        saved: { type: "boolean" },
        "no-browser": { type: "boolean" },
      },
    });
  } catch (error) {
    return fail(`${(error as Error).message}\nUsage: npm run campus -- <id> [<id> ...] [--minutes <n>] [--open] [--saved] [--no-browser]`);
  }
}

// A run on somebody's own computer has no site address: name the live page about the bot.
const userAgent = process.env.SITE_URL || process.env.GITHUB_ACTIONS ? botUserAgent : botUserAgent.replace(/\+https?:[^)]*/, "+https://namsa-site.vercel.app/resources/about/#bot");

const { values, positionals } = readOptions();
const minutes = Number(values.minutes);
if (!Number.isFinite(minutes) || minutes <= 0) fail("--minutes needs a number above 0");
const picked = pickCampuses(positionals, readCampuses());
if ("problem" in picked) fail(picked.problem);

async function readCampus(campus: Campus): Promise<Sheet | undefined> {
  const store = campusStore(campus.id);
  const saved = store.load();
  let sheet: Sheet | undefined;
  if (values.saved) sheet = remakeSheet(campus, saved);
  else {
    const start = Date.now();
    const gate = campusGate(lenientFetch());
    const fetcher = createFetcher({ userAgent, fetchImpl: gate.fetchFor(campus), timeoutMs: TIMEOUT_MS, silentAfter: SILENT_AFTER });
    const pdfText = await pdfReader();
    if (!pdfText) console.log("pdftotext is not installed: PDFs are left to a person.");
    const today = isoDay(new Date());
    const walk = await walkCampus(
      campus,
      {
        fetcher,
        pdfText,
        today,
        out: () => Date.now() - start >= minutes * 60_000 - LAST_MS,
        late: () => Date.now() - start >= minutes * 48_000,
        ...(values["no-browser"] ? {} : { browser: (url: string) => browserPage(url, { userAgent, timeoutMs: 15_000 }) }),
      },
      { again: lastSheetPages(saved).map((p) => p.url), letFile: gate.letFile },
    );
    const run = { walk, today, minutes: Math.round((Date.now() - start) / 6000) / 10, requests: fetcher.stats().requests };
    const made = makeSheet(campus, run, saved);
    store.savePages(made.pages, { visits: walk.visits, seen: walk.seen });
    sheet = made.sheet;
  }
  if (!sheet) return undefined;
  store.saveSheet(sheet, { "sheet.md": sheetMarkdown(sheet), "sheet.html": sheetHtml(sheet), "news.md": newsMarkdown(sheet) });
  const page = join(store.dir, "sheet.html");
  console.log(`${campus.name}: ${sheet.pagesRead} pages, ${sheet.sentences} sentences, ${sheet.minutes} min${sheet.cut ? " (the time was up)" : ""}`);
  console.log(`Nothing found for: ${sheet.nothing.map((t) => RULES[t].label).join("; ") || "no topic is empty"}`);
  console.log(`The sheet: ${page.replaceAll("\\", "/")}`);
  if (values.open && process.platform === "win32") await new Promise<void>((done) => execFile("explorer.exe", [resolve(page)], () => done()));
  return sheet;
}

for (const campus of picked.campuses) {
  if (!(await readCampus(campus))) console.log(`${campus.name}: no saved pages yet. Run it once without --saved.`);
}
process.exit(0);
