// Which link to open next. Pure: no network, no files. Addresses and link texts come from web pages, so they
// are only ever compared and stored as text.
import { load } from "cheerio";
import { safeUrl } from "../fetch";
import { cleanLine } from "../normalise";
import { bareHost, isInside, type Site } from "./sites";

export interface Link {
  url: string;
  text: string;
}
export interface FoundLink extends Link {
  /** The page the link is on. */
  from: string;
}
export interface Waiting extends FoundLink {
  score: number;
  /** Clicks from a start page. */
  depth: number;
}

const MAX_ADDRESS = 500;
const MAX_LINK_TEXT = 200;
const MAX_SEGMENTS = 10;
const MAX_QUEUE = 600;
const START_SCORE = 1000;
const TRAP = -100;

const TRACKING = /^(utm_\w+|fbclid|gclid|dclid|msclkid|igshid|mc_[ce]id|_gl|_ga|_hs\w+|phpsessid|jsessionid|sessionid)$/i;

/** One address per page: no fragment, no tracking or session parameters. The rest of the query stays. */
export function canonical(address: string): string | undefined {
  const url = safeUrl(address);
  if (!url || url.username || url.password) return undefined;
  url.hash = "";
  url.pathname = url.pathname.replace(/;jsessionid=[^/]*/i, "");
  for (const name of [...url.searchParams.keys()]) if (TRACKING.test(name)) url.searchParams.delete(name);
  if (![...url.searchParams.keys()].length) url.search = "";
  return url.href.length > MAX_ADDRESS ? undefined : url.href;
}

/** What makes two addresses the same page: http or https, `www.` or not, a last slash or not. */
export function pageKey(address: string): string {
  const url = new URL(canonical(address) ?? address);
  url.searchParams.sort();
  const path = url.pathname.replace(/\/(index|default)\.(html?|php|aspx?)$/i, "").replace(/\/+$/, "");
  return `${bareHost(url)}${path}${url.search}`;
}

const oneLine = (s: string) => cleanLine(s.replace(/[\p{Cc}\p{Cf}]/gu, " ")).slice(0, MAX_LINK_TEXT);

/** Every link of a page with its text, menus and footers included: that is where a site's sections are. */
export function linksOf(html: string, baseUrl: string): Link[] {
  const $ = load(html);
  const resolve = (href: string, base: string): string | undefined => {
    try {
      return new URL(href.trim(), base).href;
    } catch {
      return undefined;
    }
  };
  const base = resolve($("base[href]").first().attr("href") ?? "", baseUrl) ?? baseUrl;
  const found = new Map<string, string>();
  const add = (href: string | undefined, text: string) => {
    if (!href || href.trim().startsWith("#")) return;
    const absolute = resolve(href, base);
    const url = absolute && canonical(absolute);
    if (!url) return; // mailto:, javascript:, tel: and the like end here too
    const line = oneLine(text);
    if (line.length > (found.get(url)?.length ?? -1)) found.set(url, line);
  };
  $("a[href], area[href]").each((_, el) => {
    const a = $(el);
    const label = [a.text(), a.attr("aria-label"), a.attr("title"), a.attr("alt"), a.find("img[alt]").attr("alt")].find((t) => t?.trim());
    add(a.attr("href"), label ?? "");
  });
  // Some front pages only send the visitor on.
  $("meta[http-equiv]").each((_, el) => {
    if ($(el).attr("http-equiv")!.toLowerCase() === "refresh") add(/url\s*=\s*["']?([^"']+)/i.exec($(el).attr("content") ?? "")?.[1], "");
  });
  return [...found].map(([url, text]) => ({ url, text }));
}

type Subject = Site["subject"];
interface Topic {
  words: RegExp;
  weight: number;
  subjects?: Subject[];
}
const topic = (words: string, weight: number, ...subjects: Subject[]): Topic => ({ words: new RegExp(`\\b(?:${words})\\b`), weight, subjects });

// English and Malay. A dash, a slash or a line is a space by the time these are tried, so "F-1" is "f 1".
const TOPICS: Topic[] = [
  topic("scholarships?|scholars?|biasiswa|sponsorships?|sponsored|penajaan|tajaan|fellowships?", 5, "sponsor"),
  topic("financial aid|bantuan|zakat pendidikan|loans?|pinjaman", 3, "sponsor"),
  topic("international (?:students?|applicants?|admissions?)|pelajar antarabangsa|f 1|visas?", 4, "transfer", "summer", "term_abroad", "tax"),
  topic("eligibility|eligible|who can apply|kelayakan|syarat|requirements?", 4),
  topic("apply|applying|applications?|permohonan|memohon", 2),
  topic("deadlines?|important dates|tarikh tutup|tarikh penting", 3),
  topic("faqs?|frequently asked questions|soalan lazim", 3),
  topic("internships?|latihan industri|graduate program(?:me)?s?|careers?|kerjaya", 3, "work"),
  topic("summer|undergraduate research", 3, "summer"),
  topic("passports?|pasport|consular|konsular|emergency certificates?|perakuan cemas|postal vot(?:e|es|er|ers|ing)|undi pos", 4, "services"),
  topic("transfers?|transferring|articulation|american degree|adtp", 4, "transfer"),
  topic("study abroad|exchange|luar negara", 3, "term_abroad"),
  topic("recognition|recogni[sz]ed|pengiktirafan", 3, "work"),
  topic("foreign students?|tax treat(?:y|ies)|form 8843|nonresidents?", 4, "tax"),
  topic("united states|usa|amerika syarikat|amerika|washington|new york|los angeles", 3),
];
const SUBJECT_BONUS = 3;
const SITE_WORD = 8;

const YEAR = /\b(?:19|20)\d\d\b/;
const NEWS = /\b(?:news|newsroom|berita|press|media|siaran|archives?|arkib)\b/;
const MINUS: [RegExp, number][] = [
  [/\b(?:tenders?|sebut ?harga|procurement|perolehan|quotations?)\b/, 10],
  [/\b(?:directory|direktori|staff)\b/, 6],
  [/\b(?:privacy|privasi|disclaimer|penafian|cookies?|annual reports?|laporan tahunan|investors?)\b/, 5],
];

const FILES = /\.(?:jpe?g|png|gif|svg|webp|avif|ico|bmp|tiff?|zip|rar|7z|t?gz|docx?|xlsx?|pptx?|od[tsp]|csv|mp[34]|m4[av]|avi|mov|wmv|webm|css|js|json|xml|ics|exe|msi|apk|dmg)$/i;
const LOGIN = /^(?:log-?_?(?:in|on|out|masuk)|sign-?_?(?:in|up|out)|wp-(?:login|admin)|sso|saml2?|oauth2?|my-?account|cart|checkout|(?:forgot|reset|lost)-?password)(?:\.\w+)?$/i;
const LOGIN_HOST = /^(?:log-?in|sign-?in|sso|auth|accounts?|idp|webmail)\./i;
const LOGIN_TEXT = /^(?:log ?(?:in|on|out|masuk)|sign ?(?:in|up|out)|daftar masuk)$/i;
const SEGMENT_TRAP = /^(?:search|search-results|carian|feed|rss|atom|print|printpdf|share|gallery|galleries|galeri|photo-?gallery|photos?|albums?)(?:\.\w+)?$/i;
const PARAM_TRAP = /^(?:q|s|search|query|keywords?|keys|searchword|search_api_fulltext|print|share|replytocom|feed|ical|outlook-ical|tribe-bar-date|eventdate|date|month|day)$/i;
const EVENTS = /\b(?:events?|calendar|kalendar|takwim|acara)\b/;
const MONTH = /\b20\d\d (?:0?[1-9]|1[0-2])\b/;
const LANG_PARAM = /^(?:lang|language|locale|hl)$/i;
const OUR_LANG = /^(?:en|ms|my|bm)(?:[-_]\w+)?$/i;
// Codes that are also plain words in an address ("it", "id") are left out.
const OTHER_LANG = /^(?:fr|de|es|zh|cn|ja|jp|ko|ar|ta|th|vi|pt|ru|tr|pl|ht|(?!en|ms)[a-z]{2}[-_](?:[a-z]{2}|han[st]))$/i;

function decoded(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
const spaced = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const addressWords = (url: URL) => spaced(decoded(url.pathname + url.search).replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2"));

/** Links that never lead to a page worth reading, or that never end. */
export function isTrap({ url: address, text }: Link): boolean {
  const url = new URL(address);
  const segments = url.pathname.split("/").filter(Boolean).map(decoded);
  if (segments.length > MAX_SEGMENTS || segments.some((s) => segments.filter((other) => other === s).length > 2)) return true;
  if (FILES.test(url.pathname) || LOGIN_HOST.test(url.hostname) || LOGIN_TEXT.test(text.replace(/-/g, " "))) return true;
  if (segments.some((s) => LOGIN.test(s) || SEGMENT_TRAP.test(s)) || (segments[0] !== undefined && OTHER_LANG.test(segments[0]))) return true;
  for (const [name, value] of url.searchParams) {
    if (PARAM_TRAP.test(name) || (LANG_PARAM.test(name) && !OUR_LANG.test(value))) return true;
    if (/^(?:format|type|tmpl)$/i.test(name) && /^(?:feed|rss|atom|pdf|print|component|raw)$/i.test(value)) return true;
  }
  const words = addressWords(url);
  return EVENTS.test(words) && MONTH.test(words);
}

/** Whether one of the site's own words stands in the text, whatever the capitals and dashes. */
export function hasWord(text: string, words: string[] | undefined): boolean {
  if (!words?.length) return false;
  const all = ` ${spaced(text)} `;
  return words.some((w) => all.includes(` ${spaced(w)} `));
}

/** How likely a link is to lead to something for a Malaysian student. Below zero it is not opened. */
export function scoreLink(link: FoundLink, site: Pick<Site, "subject" | "words">): number {
  if (isTrap(link)) return TRAP;
  const text = spaced(link.text);
  const address = addressWords(new URL(link.url));
  const from = addressWords(new URL(link.from));
  let score = 0;
  for (const { words, weight, subjects } of TOPICS) {
    const own = subjects?.includes(site.subject) ?? false;
    const hits = Number(words.test(text)) + Number(words.test(address));
    if (hits > 0) score += weight + (own ? SUBJECT_BONUS : 0) + (hits - 1);
    else if (own && words.test(from)) score += 1; // "Read more" on a page about the subject
  }
  if (hasWord(`${text} | ${address}`, site.words)) score += SITE_WORD;
  if (NEWS.test(address)) score -= YEAR.test(address) ? 7 : 2;
  for (const [words, cost] of MINUS) if (words.test(text) || words.test(address)) score -= cost;
  return score;
}

export const isPdf = (address: string): boolean => /\.pdf$/i.test(new URL(address).pathname);

/** The addresses of one site that still wait to be opened. Each page gets in once. */
export class Frontier {
  private readonly queue = new Map<string, Waiting>();
  private readonly opened = new Set<string>();
  private readonly secureHosts: Set<string>;

  constructor(private readonly site: Site) {
    this.secureHosts = new Set(site.start.map((s) => new URL(s)).filter((u) => u.protocol === "https:").map(bareHost));
  }

  addStarts(): void {
    for (const start of this.site.start) this.put({ url: start, text: "", from: start, score: START_SCORE, depth: 0 });
  }

  add(link: FoundLink, depth: number): void {
    const address = canonical(link.url);
    if (!address || !isInside(address, this.site)) return;
    const url = new URL(address);
    if (this.secureHosts.has(bareHost(url))) url.protocol = "https:";
    const score = scoreLink({ ...link, url: url.href }, this.site);
    if (score >= 0) this.put({ ...link, url: url.href, score, depth });
  }

  /** Puts back what an earlier run, or a stop, left waiting. */
  put(entry: Waiting): void {
    const key = pageKey(entry.url);
    const before = this.queue.get(key);
    if (this.opened.has(key) || (before && before.score >= entry.score)) return;
    this.queue.set(key, before ? { ...entry, depth: Math.min(before.depth, entry.depth) } : entry);
    // A page can carry thousands of links; the worst ones would never be reached.
    if (this.queue.size > MAX_QUEUE * 1.5) for (const w of this.waiting().slice(MAX_QUEUE)) this.queue.delete(pageKey(w.url));
  }

  /** The page is read, or was reached under another address. */
  markOpened(address: string): void {
    const key = pageKey(address);
    this.opened.add(key);
    this.queue.delete(key);
  }

  /** Puts back a page that `next` gave out but nobody read. */
  reopen(entry: Waiting): void {
    this.opened.delete(pageKey(entry.url));
    this.put(entry);
  }

  next({ pdfs }: { pdfs: boolean }): Waiting | undefined {
    const best = this.waiting().find((w) => pdfs || !isPdf(w.url));
    if (best) this.markOpened(best.url);
    return best;
  }

  /** Best score first, then nearest to the start, then first seen. */
  waiting(): Waiting[] {
    return [...this.queue.values()].sort((a, b) => b.score - a.score || a.depth - b.depth);
  }
}
