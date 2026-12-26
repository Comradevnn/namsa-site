/**
 * npm run campus:measure -- <id> [<id> ...] [--misses] [--dir <folder>]
 *
 * How much of what people found by hand (src/content/facts, by campus) stands on the sheet the campus finder made.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { TOPICS, type Topic } from "./campus-topics";
import { pageKey } from "./frontier";
import { CAMPUS_OUT, readPageFiles, type Log, type Sheet } from "./campus-store";
import type { FinderPage } from "./types";

export interface Card {
  slug: string;
  says: { quote: string; url: string }[];
}
export type Miss = "page never seen" | "page seen but not opened" | "refused or no answer" | "page read but sentence not chosen" | "sentence not on the page any more";
export interface CardResult {
  slug: string;
  topic: Topic | "other";
  right: number;
  quotes: number;
  misses: { quote: string; url: string; why: Miss }[];
}

const OF_SLUG: [RegExp, Topic][] = [
  [/a-level/, "a-level"],
  [/insurance/, "insurance"],
  [/tax/, "tax"],
  [/(?:asia-grant|fellowship|conference-|travel-|research-|writing-|summer-|malaysia-scholarship)/, "study-money"],
  [/(?:emergency|loans?|visa-fund)/, "emergency"],
  [/(?:grant|tuition-help|college-aid|impact-award|scholarship|award)/, "aid"],
  [/group/, "group"],
  [/pantry/, "food"],
];
/** A card's topic, from the end of its slug: "example-a-level" is about A-Levels. */
export function topicOfSlug(slug: string, campus: string): Topic | "other" {
  const rest = slug.startsWith(`${campus}-`) ? slug.slice(campus.length + 1) : slug;
  return TOPICS.find((t) => t === rest) ?? OF_SLUG.find(([words]) => words.test(rest))?.[1] ?? "other";
}

const flat = (s: string) => s.normalize("NFKC").replace(/\s+/g, " ").trim();
const LONG = 40;
const SHORT = 25;
const stands = (quote: string, text: string) => text.includes(quote) || (text.length >= LONG && quote.includes(text));

export function measure(cards: Card[], campus: string, sheet: Sheet, log: Log, pages: FinderPage[]): { cards: CardResult[]; keyPages: number; pagesRead: number } {
  const lines = Object.values(sheet.topics).flatMap((list) => list.flatMap((p) => p.sentences.map((s) => ({ key: pageKey(p.url), text: flat(s.text) }))));
  const read = new Map(pages.flatMap((p) => [p.url, p.finalUrl ?? p.url].map((u) => [pageKey(u), p] as const)));
  const visits = new Map(log.visits.flatMap((v) => [v.url, v.finalUrl ?? v.url].map((u) => [pageKey(u), v] as const)));
  const seen = new Set(log.seen.map(pageKey));
  const why = (quote: string, url: string): Miss => {
    const key = pageKey(url);
    const page = read.get(key);
    if (page) return stands(quote, flat(page.lines.join(" "))) ? "page read but sentence not chosen" : "sentence not on the page any more";
    const visit = visits.get(key);
    if (visit) return visit.outcome === "gone" ? "sentence not on the page any more" : "refused or no answer";
    return seen.has(key) ? "page seen but not opened" : "page never seen";
  };
  const results = cards.map((card): CardResult => {
    const misses: CardResult["misses"] = [];
    for (const { quote, url } of card.says) {
      const q = flat(quote);
      if (!lines.some((l) => stands(q, l.text) && (q.length >= SHORT || l.key === pageKey(url)))) misses.push({ quote, url, why: why(q, url) });
    }
    return { slug: card.slug, topic: topicOfSlug(card.slug, campus), right: card.says.length - misses.length, quotes: card.says.length, misses };
  });
  const keys = new Set(cards.flatMap((c) => c.says.map((s) => pageKey(s.url))));
  return { cards: results, keyPages: keys.size, pagesRead: [...keys].filter((k) => read.has(k)).length };
}

const FACTS = "src/content/facts";
/** Only the campuses asked for are opened: a file's name starts with the campus's id. */
export function readCards(campus: string, dir = FACTS): Card[] {
  return readdirSync(dir)
    .filter((f) => f.startsWith(`${campus}-`) && f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as Card & { campus?: string })
    .filter((c) => c.campus === campus);
}

function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { misses: { type: "boolean" }, dir: { type: "string", default: CAMPUS_OUT } } });
  if (positionals.length === 0) {
    console.error("Usage: npm run campus:measure -- <id> [<id> ...] [--misses]");
    process.exit(2);
  }
  const rows: string[] = [];
  const all: CardResult[] = [];
  const total = { keyPages: 0, pagesRead: 0 };
  for (const id of positionals) {
    const dir = join(values.dir, id);
    if (!existsSync(join(dir, "sheet.json"))) {
      console.log(`${id}: no sheet yet. Run: npm run campus -- ${id}`);
      continue;
    }
    const json = (name: string): unknown => JSON.parse(readFileSync(join(dir, name), "utf8"));
    const sheet = json("sheet.json") as Sheet;
    const r = measure(readCards(id), id, sheet, json("crawl.json") as Log, readPageFiles(join(dir, "pages")));
    const sum = (list: CardResult[], n: (c: CardResult) => number) => list.reduce((a, c) => a + n(c), 0);
    rows.push(
      [id.padEnd(18), `cards ${r.cards.filter((c) => c.right > 0).length}/${r.cards.length}`.padEnd(13), `quotes ${sum(r.cards, (c) => c.right)}/${sum(r.cards, (c) => c.quotes)}`.padEnd(15), `pages ${r.pagesRead}/${r.keyPages}`.padEnd(12), `sheet ${sheet.sentences} sentences, ${sheet.pagesRead} pages read, ${sheet.requests} requests, ${sheet.minutes} min`].join("  "),
    );
    all.push(...r.cards);
    total.keyPages += r.keyPages;
    total.pagesRead += r.pagesRead;
  }
  const line = (name: string, list: CardResult[]) => `${name.padEnd(18)}  cards ${list.filter((c) => c.right > 0).length}/${list.length}`.padEnd(35) + `quotes ${list.reduce((a, c) => a + c.right, 0)}/${list.reduce((a, c) => a + c.quotes, 0)}`;
  console.log(rows.join("\n"));
  console.log(`\n${line("all", all)}  pages ${total.pagesRead}/${total.keyPages}\n`);
  for (const topic of [...TOPICS, "other"] as const) {
    const list = all.filter((c) => c.topic === topic);
    if (list.length > 0) console.log(line(topic, list));
  }
  const misses = all.flatMap((c) => c.misses);
  console.log("");
  for (const why of [...new Set(misses.map((m) => m.why))].sort()) console.log(`${String(misses.filter((m) => m.why === why).length).padStart(4)} ${why}`);
  if (values.misses) for (const c of all) for (const m of c.misses) console.log(`- ${c.right === 0 ? "[card] " : ""}${c.slug} | ${m.why} | ${m.url} | ${m.quote.slice(0, 160)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
