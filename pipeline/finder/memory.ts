// What the weekly look remembers between two runs. These files are public: addresses, validators, fingerprints, days and
// our own quotes, never the text of a page.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z, type ZodType } from "zod";
import { safeName, toJson } from "../files";
import { pageKey } from "./frontier";

export const MOST_KNOWN = 2000;
export const MOST_FILES_KNOWN = 500;
export const MOST_TOLD = 1000;

const day = z.iso.date();
const hash = z.string().regex(/^[0-9a-f]{12}$/);
const fingerprint = z.string().regex(/^[0-9a-f]{32}$/);
const validator = z.string().regex(/^[\x20-\x7e]{1,200}$/);

const findingSchema = z.strictObject({
  slug: z.string(),
  why: z.string().max(80),
  /** Only ever a quote of the fact's own. */
  quote: z.string().optional(),
  /** Short hash of the page's sentence, so that another one is told as new. */
  words: hash.optional(),
  /** A date for applying that the fact doesn't have. */
  date: day.optional(),
  since: day,
});
export type Finding = z.infer<typeof findingSchema>;

const answer = {
  finalUrl: z.url().optional(),
  etag: validator.optional(),
  lastModified: validator.optional(),
  /** Of the page's text. */
  text: fingerprint.optional(),
  /** The day its text was last read. */
  read: day.optional(),
};
const failure = {
  /** Failures in a row, and why the last one was. */
  failures: z.number().int().nonnegative(),
  why: z.string().max(20).optional(),
  /** The kinds of failure a person has been told of since the last answer: each is news once. */
  whysTold: z.array(z.string().max(20)).optional(),
};
const factPageSchema = z.strictObject({
  ...answer,
  /** The day it was last read, or the server last said that it hasn't changed. */
  confirmed: day.optional(),
  /** The day it last failed us, when that is later. */
  tried: day.optional(),
  ...failure,
  /** Of everything we checked the page for: an edited fact is a new question. */
  asked: fingerprint.optional(),
  rules: z.number().int().optional(),
  findings: z.array(findingSchema),
});
export type FactPage = z.infer<typeof factPageSchema>;

const factPagesSchema = z.strictObject({
  /** By `pageKey`. */
  pages: z.record(z.string(), factPageSchema),
  /** Facts whose last date has passed, and which date we have told a person about. */
  passed: z.record(z.string(), day),
});
export type FactPages = z.infer<typeof factPagesSchema>;

const sitePageSchema = z.strictObject({
  ...answer,
  score: z.number(),
  /** Has links that nobody got to: next time it is asked for in full. */
  waiting: z.literal(true).optional(),
});
export type SitePage = z.infer<typeof sitePageSchema>;

const siteMemorySchema = z.strictObject({
  /** The day of the last look. Missing until a first look was finished. */
  looked: day.optional(),
  /** The last look ran out of time or requests: this site goes first. */
  cut: z.literal(true).optional(),
  by: z.enum(["sitemap", "links"]).optional(),
  /** Not every sitemap file was read. Then `files` are the ones that were, at this look or before. */
  partial: z.literal(true).optional(),
  files: z.array(hash).max(MOST_FILES_KNOWN).optional(),
  /** Its sitemap had nothing for us at the first look: we go by its links, and by the sitemap too. */
  poorMap: z.literal(true).optional(),
  /** Of its line in the list of sites and of our rules for links: when they change, the site is learned again. */
  setting: fingerprint.optional(),
  ...failure,
  /** Set when the site has more pages than we remember: an unknown address with this score or less is no news. */
  floor: z.number().optional(),
  known: z.array(hash).max(MOST_KNOWN),
  /** Pages we know that changed, and nobody has read since: the one that has waited longest first. */
  changed: z.array(hash).optional(),
  /** Pages that gave no answer last time. They get one more try, after the new ones. */
  noAnswer: z.array(hash).optional(),
  /** What its pages have told us, each with its page: a page that changes is news only when it says something else. */
  told: z.array(hash).max(MOST_TOLD).optional(),
  /** Pages we have read, by address. */
  pages: z.record(z.string(), sitePageSchema),
});
export type SiteMemory = z.infer<typeof siteMemorySchema>;

const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
export const fingerprintOf = (text: string) => sha(text).slice(0, 32);
/** Counters and clocks tick: "closed 41 days ago" is no other sentence than "closed 48 days ago". */
const COUNTER = /\d[\d,]*(?=\s*(?:seconds?|minutes?|hours?|days?|weeks?|visitors?|views?|visits|saat|minit|jam|hari|minggu|pelawat)\b)/gi;
const CLOCK = /\b\d{1,2}(?::\d\d){1,2}\b|\b\d{1,2}[.]\d\d(?=\s*(?:[ap]\.?m\b|pagi|petang|malam|tengah hari))/gi;
const steady = (sentence: string) => sentence.replace(COUNTER, "#").replace(CLOCK, "#");
export const wordsHash = (sentence: string) => sha(steady(sentence)).slice(0, 12);
export const tidingHash = (address: string, words: string) => sha(`${pageKey(address)} ${steady(words)}`).slice(0, 12);
export const shortHash = (address: string) => sha(pageKey(address)).slice(0, 12);

const sorted = <T>(record: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)));

export interface Memory {
  factPages(): FactPages;
  saveFactPages(memory: FactPages): void;
  site(id: string): SiteMemory;
  saveSite(id: string, memory: SiteMemory): void;
  /** Files that could not be read, so that part started afresh. */
  broken: string[];
}

export function fileMemory(dir: string): Memory {
  const broken: string[] = [];
  const load = <T>(name: string, schema: ZodType<T>, fresh: T): T => {
    const file = join(dir, name);
    if (!existsSync(file)) return fresh;
    try {
      return schema.parse(JSON.parse(readFileSync(file, "utf8")));
    } catch {
      if (!broken.includes(name)) broken.push(name);
      return fresh;
    }
  };
  // Through the schema again: it settles the order of the fields, so that only what changed differs.
  const save = <T>(name: string, schema: ZodType<T>, data: T) => {
    const content = toJson(schema.parse(data));
    const file = join(dir, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(`${file}.tmp`, content, "utf8");
    renameSync(`${file}.tmp`, file);
  };
  const siteFile = (id: string) => `sites/${safeName(id)}.json`;
  return {
    broken,
    factPages: () => load("pages.json", factPagesSchema, { pages: {}, passed: {} }),
    saveFactPages: (m) => save("pages.json", factPagesSchema, { pages: sorted(m.pages), passed: sorted(m.passed) }),
    site: (id) => load(siteFile(id), siteMemorySchema, { failures: 0, known: [], pages: {} }),
    saveSite: (id, m) => save(siteFile(id), siteMemorySchema, { ...m, known: [...m.known].sort(), pages: sorted(m.pages) }),
  };
}
