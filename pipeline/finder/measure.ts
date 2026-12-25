// Measures the facts step against pages that people have already read. It only counts: every "may apply" on a page
// nobody has judged is listed in full, for a person to say whether it is right.
//   npm run find:measure -- --key <file> --pages <folder> --truth <file> --half tune|hold [--judged <file>] [--out <file>]
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { cleanLine } from "../normalise";
import { findFacts, isYes } from "./facts";
import type { FactKind, FinderPage, FoundFact } from "./types";
import { fold } from "./words";

const keySchema = z.object({
  rows: z.array(z.object({ id: z.string(), quotes: z.array(z.object({ column: z.string(), quote: z.string(), page: z.string().nullish() })) })),
});
const truthSchema = z.object({ closed: z.array(z.string()), split: z.record(z.string(), z.enum(["tune", "hold"])) });
type Key = z.infer<typeof keySchema>;
type Truth = z.infer<typeof truthSchema>;
export type Half = "tune" | "hold";
export type QuoteKind = FactKind | "other";

/** The kind a column of the key stands for. */
export function kindOfColumn(column: string): QuoteKind {
  if (/^who\b/i.test(column)) return "who";
  if (/\bgives\b/i.test(column)) return "gives";
  if (/\basks\b/i.test(column)) return "asks";
  return /\bdate\b/i.test(column) ? "date" : "other";
}

/** Which half a page's site is in; a site covers its subdomains, the longest match first. */
export function halfOf(url: string, split: Truth["split"]): Half | undefined {
  const parts = new URL(url).hostname.split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    const half = split[parts.slice(i).join(".")];
    if (half) return half;
  }
  return undefined;
}

/** One address, however it was written down. */
const sameAddress = (url: string) => {
  let s = url;
  try {
    s = decodeURI(url);
  } catch {
    // Kept as it was written.
  }
  return s.replace(/^https?:\/\/(?:www\.)?/i, "").replace(/#.*$/, "").replace(/\/$/, "").toLowerCase();
};
const plain = (s: string) => fold(s).toLowerCase().replace(/^[\s"']+|[\s"'.;,]+$/g, "");

/** A saved page. A PDF was saved twice over: only its reading order counts, and lines broken in mid-sentence are joined. */
export function parseSaved(text: string): FinderPage {
  const [head = "", ...rest] = text.replace(/\r\n?/g, "\n").split(/\n\n/);
  const field = (name: string) => new RegExp(`^${name}:[ \\t]*(.*)$`, "m").exec(head)?.[1]?.trim() ?? "";
  const body = rest.join("\n\n").split(/^--- LINKS ---$/m)[0]!;
  const halves = body.split(/^--- READING ORDER ---$/m);
  const lines = halves.at(-1)!.split("\n").map(cleanLine).filter(Boolean);
  const isPdf = field("TITLE") === "(PDF)";
  const joined = isPdf ? lines.reduce<string[]>((out, line) => {
    const last = out.at(-1);
    if (last !== undefined && !/[.:;?!]$/.test(last) && (last.length >= 60 || /^[\p{Ll}(]/u.test(line)) && !/^\(?(?:[ivx]{1,4}|[a-z]|\d{1,2})[.)]/.test(line)) out[out.length - 1] = `${last} ${line}`;
    else out.push(line);
    return out;
  }, []) : lines;
  const finalUrl = field("FINAL");
  return { url: field("URL"), ...(finalUrl && { finalUrl }), readOn: field("READ"), title: field("TITLE"), lines: joined };
}

const contains = (a: string, b: string) => a.length >= 8 && b.length >= 8 && (a.includes(b) || b.includes(a));

export interface Judged {
  url: string;
  label: string;
  quote: string;
  conditions: string[];
  /** What a person said: right, wrong, or not looked at yet. */
  verdict?: boolean;
}
export interface Measure {
  pages: number;
  kinds: Record<QuoteKind, { found: number; sameKind: number; total: number }>;
  /** Pages that are closed to our reader and got a yes all the same. */
  wrong: Judged[];
  /** Yeses on pages the key says nothing about. */
  toJudge: Judged[];
  /** Limits the key names that a yes on the same page left off. */
  left: { id: string; url: string; quote: string }[];
  missed: { id: string; kind: QuoteKind; url: string; quote: string; saved: boolean }[];
  yesPages: number;
  score: number;
}

export function measure(pages: FinderPage[], key: Key, truth: Truth, half: Half, judged: Record<string, boolean> = {}): Measure {
  const mine = pages.filter((p) => halfOf(p.url, truth.split) === half);
  const facts = new Map<string, FoundFact[]>();
  for (const page of mine) {
    const found = findFacts(page, { today: page.readOn });
    for (const url of [page.url, page.finalUrl ?? page.url]) facts.set(sameAddress(url), found);
  }
  const quotes = key.rows.flatMap((r) => r.quotes.flatMap((q) => (q.page && halfOf(q.page, truth.split) === half ? [{ id: r.id, kind: kindOfColumn(q.column), page: q.page, quote: q.quote }] : [])));
  const kinds = Object.fromEntries((["who", "gives", "asks", "date", "other"] as const).map((k) => [k, { found: 0, sameKind: 0, total: 0 }])) as Measure["kinds"];
  const result: Measure = { pages: mine.length, kinds, wrong: [], toJudge: [], left: [], missed: [], yesPages: 0, score: 0 };

  for (const q of quotes) {
    const here = facts.get(sameAddress(q.page));
    const hits = (here ?? []).filter((f) => contains(plain(f.quote), plain(q.quote)));
    const row = kinds[q.kind];
    row.total++;
    if (hits.length > 0) row.found++;
    else result.missed.push({ id: q.id, kind: q.kind, url: q.page, quote: q.quote, saved: here !== undefined });
    if (hits.some((f) => q.kind === "other" || f.kind === q.kind)) row.sameKind++;
    const yes = (here ?? []).filter((f) => isYes(f.label));
    const carried = yes.flatMap((f) => [f.quote, ...(f.conditions ?? [])]);
    if (q.kind === "who" && yes.length > 0 && !carried.some((c) => contains(plain(c), plain(q.quote)))) result.left.push({ id: q.id, url: q.page, quote: q.quote });
  }

  const closed = new Set(truth.closed.map(sameAddress));
  const known = new Set(quotes.filter((q) => q.kind === "who").map((q) => sameAddress(q.page)));
  for (const page of mine) {
    const yes = facts.get(sameAddress(page.url))!.filter((f) => isYes(f.label));
    if (yes.length === 0) continue;
    result.yesPages++;
    const list = yes.map((f): Judged => {
      const verdict = judged[`${page.url} ${f.quote}`];
      return { url: page.url, label: f.label!, quote: f.quote, conditions: f.conditions ?? [], ...(verdict !== undefined && { verdict }) };
    });
    const at = [page.url, page.finalUrl ?? page.url].map(sameAddress);
    if (at.some((a) => closed.has(a))) result.wrong.push(...list);
    else if (!at.some((a) => known.has(a))) result.toJudge.push(...list);
  }
  const wrongPages = new Set([...result.wrong, ...result.toJudge.filter((j) => j.verdict === false)].map((j) => j.url)).size;
  result.score = Object.values(kinds).reduce((sum, k) => sum + k.found, 0) - 10 * wrongPages;
  return result;
}

export function report(m: Measure, half: Half): string {
  const list = (items: Judged[]) =>
    items.flatMap((j) => [`- ${j.url}`, `  ${j.label}${j.verdict === undefined ? "" : j.verdict ? " (judged right)" : " (judged WRONG)"}: ${j.quote}`, ...j.conditions.map((c) => `    limit: ${c}`)]);
  const judged = m.toJudge.filter((j) => j.verdict !== undefined);
  return [
    `Half: ${half}. Pages: ${m.pages}, with a yes: ${m.yesPages}.`,
    "",
    "kind    found  same kind  of",
    ...Object.entries(m.kinds).map(([k, v]) => `${k.padEnd(7)} ${String(v.found).padStart(5)}  ${String(v.sameKind).padStart(9)}  ${v.total}`),
    "",
    `Wrong yes on a closed page: ${m.wrong.length}`,
    ...list(m.wrong),
    "",
    `Yes on a page the key has no who-quote for: ${m.toJudge.length} (judged ${judged.length}, wrong ${judged.filter((j) => !j.verdict).length})`,
    ...list(m.toJudge),
    "",
    `Limits left off a yes: ${m.left.length}`,
    ...m.left.map((l) => `- ${l.id} ${l.url}\n  ${l.quote}`),
    "",
    `Quotes not found: ${m.missed.length}`,
    ...m.missed.map((l) => `- ${l.id} ${l.kind}${l.saved ? "" : " (page not saved)"} ${l.url}\n  ${l.quote}`),
    "",
    `Score (found minus ten for each page with a wrong yes): ${m.score}`,
  ].join("\n");
}

function main(): number {
  const { values } = parseArgs({
    options: { key: { type: "string" }, pages: { type: "string" }, truth: { type: "string" }, half: { type: "string" }, judged: { type: "string" }, out: { type: "string" } },
  });
  const { key, pages, truth, half } = values;
  if (!key || !pages || !truth || (half !== "tune" && half !== "hold")) {
    console.error("Usage: find:measure --key <file> --pages <folder> --truth <file> --half tune|hold [--judged <file>] [--out <file>]");
    return 2;
  }
  const json = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));
  const theTruth = truthSchema.parse(json(truth));
  // The other half's pages are dropped by their address, before anything else is read from them.
  const saved = readdirSync(pages)
    .filter((f) => f.endsWith(".txt"))
    .map((f) => readFileSync(join(pages, f), "utf8"))
    .filter((text) => {
      const url = /^URL:[ \t]*(\S+)/m.exec(text)?.[1];
      return url !== undefined && halfOf(url, theTruth.split) === half;
    })
    .map(parseSaved);
  const judged = values.judged ? z.record(z.string(), z.boolean()).parse(json(values.judged)) : {};
  const text = report(measure(saved, keySchema.parse(json(key)), theTruth, half, judged), half);
  if (values.out) writeFileSync(values.out, `${text}\n`);
  console.log(text);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exit(main());
