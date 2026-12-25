// The addresses a site lists in its sitemaps. The files are untrusted: they are scanned for a few tags, never parsed as
// XML, so entities mean nothing, and every address must lie on the site's own hosts.
import type { createFetcher } from "../fetch";
import { canonical } from "./frontier";
import { isInside, type Site } from "./sites";
import { whyFailed, type Why } from "./look-read";

const MOST_FILES = 10;
const MOST_ENTRIES = 50_000;

export interface Entry {
  url: string;
  /** YYYY-MM-DD, as the site gives it. */
  date?: string;
}
export interface SitemapFile {
  pages: Entry[];
  files: Entry[];
  /** It had more entries than we take. */
  more: boolean;
}

export function parseSitemap(xml: string): SitemapFile {
  const out: SitemapFile = { pages: [], files: [], more: false };
  let kind: "url" | "sitemap" | undefined;
  let entry: Partial<Entry> = {};
  for (const [, slash, tag, text] of xml.replace(/<!\[CDATA\[|\]\]>/g, "").matchAll(/<(\/?)(url|sitemap|loc|lastmod)\b[^<>]*>([^<]*)/gi)) {
    const name = tag!.toLowerCase();
    if (name === "url" || name === "sitemap") {
      if (slash && kind === name && entry.url) (kind === "url" ? out.pages : out.files).push(entry as Entry);
      kind = slash ? undefined : name;
      entry = {};
      if (out.pages.length + out.files.length >= MOST_ENTRIES) return { ...out, more: true };
    } else if (!slash && kind) {
      const value = text!.trim().replace(/&amp;|&#38;/g, "&");
      const day = /^\d{4}-\d\d-\d\d/.exec(value)?.[0];
      if (name === "loc") entry.url = value;
      else if (day) entry.date = day;
    }
  }
  return out;
}

/** A date that most of a file's pages share is the day the file was made, not the day a page changed. */
export function ownDates(pages: Entry[], today: string): Entry[] {
  const count = new Map<string, number>();
  for (const { date } of pages) if (date) count.set(date, (count.get(date) ?? 0) + 1);
  const isOwn = (date: string) => date <= today && count.get(date)! <= pages.length / 2;
  return pages.map(({ url, date }) => (date && isOwn(date) ? { url, date } : { url }));
}

export interface SiteMap {
  pages: Entry[];
  /** Some of it was left unread, so an address we don't know may still be old. */
  partial: boolean;
  /** A file that should be there didn't come, and why. */
  failed?: Why;
  /** None of the site's front doors answered. */
  silent: boolean;
}

export async function readSitemaps(site: Site, fetcher: Pick<ReturnType<typeof createFetcher>, "robots" | "sitemap">, today: string, out: () => boolean): Promise<SiteMap> {
  const wholeSite = { start: site.start, hosts: site.hosts }; // a sitemap may lie outside `within`
  const waiting: Entry[] = [];
  const origins = [...new Set(site.start.map((s) => new URL(s).origin))];
  let answered = 0;
  for (const origin of origins) {
    const robots = await fetcher.robots(origin);
    if (robots.silent) continue;
    answered++;
    const named = robots.sitemaps.filter((s) => isInside(s, wholeSite));
    waiting.push(...(named.length > 0 ? named : [`${origin}/sitemap.xml`]).map((url) => ({ url })));
  }
  const map: SiteMap = { pages: [], partial: answered < origins.length, silent: answered === 0 };
  const seen = new Set<string>();
  while (waiting.length > 0) {
    waiting.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
    const address = canonical(waiting.shift()!.url);
    if (!address || seen.has(address) || !isInside(address, wholeSite)) continue;
    if (seen.size >= MOST_FILES || map.pages.length >= MOST_ENTRIES || out()) {
      map.partial = true;
      break;
    }
    seen.add(address);
    const { outcome, httpStatus, body, silent } = await fetcher.sitemap(address);
    if (outcome !== "ok") {
      const why = whyFailed({ outcome, httpStatus, silent });
      if (why === "gone") continue;
      map.failed = why;
      map.partial = true;
      continue;
    }
    const file = parseSitemap(body ?? "");
    if (file.more) map.partial = true;
    waiting.push(...file.files);
    for (const page of ownDates(file.pages, today)) if (isInside(page.url, site)) map.pages.push(page);
  }
  return map;
}
