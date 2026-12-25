// What the weekly look remembers between two runs. These files are public: addresses, validators, fingerprints, days and
// our own quotes, never the text of a page.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z, type ZodType } from "zod";
import { safeName, toJson } from "../files";
import { pageKey } from "./frontier";

export const MOST_KNOWN = 2000;

const day = z.iso.date();
const fingerprint = z.string().regex(/^[0-9a-f]{32}$/);
const validator = z.string().regex(/^[\x20-\x7e]{1,200}$/);

const findingSchema = z.strictObject({
  slug: z.string(),
  why: z.string().max(80),
  /** Only ever a quote of the fact's own. */
  quote: z.string().optional(),
  /** Short hash of the page's sentence, so that another one is told as new. */
  words: z.string().regex(/^[0-9a-f]{12}$/).optional(),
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
const factPageSchema = z.strictObject({
  ...answer,
  /** The day it was last read, or the server last said that it hasn't changed. */
  confirmed: day.optional(),
  /** Failures in a row. */
  failures: z.number().int().nonnegative(),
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
  /** Not every sitemap file was read. */
  partial: z.literal(true).optional(),
  failures: z.number().int().nonnegative(),
  /** Set when the site has more pages than we remember: an unknown address with this score or less is no news. */
  floor: z.number().optional(),
  known: z.array(z.string().regex(/^[0-9a-f]{12}$/)).max(MOST_KNOWN),
  /** New pages that gave no answer last time: they go last, or they would stop the look at the same place for ever. */
  noAnswer: z.array(z.string().regex(/^[0-9a-f]{12}$/)).optional(),
  /** Pages we have read, by address. */
  pages: z.record(z.string(), sitePageSchema),
});
export type SiteMemory = z.infer<typeof siteMemorySchema>;

const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
export const fingerprintOf = (text: string) => sha(text).slice(0, 32);
export const wordsHash = (sentence: string) => sha(sentence).slice(0, 12);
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
