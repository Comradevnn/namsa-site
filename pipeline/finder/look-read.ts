// One page for the weekly look: asked for only if it changed, and read without a browser.
import { daysBetween } from "../../src/lib/dates";
import type { createFetcher, FetchOutcome } from "../fetch";
import { normalise } from "../normalise";
import { isPdf } from "./frontier";
import { fingerprintOf } from "./memory";
import type { PdfReader } from "./pdf";
import type { FinderPage } from "./types";

/**
 * silent: no answer. trouble: the server's own error. gone: 404 or 410. moved: sent on to a host we don't visit.
 * js and pdf: this program can't read it. unreadable: anything else. stumbled: our own program tripped over it.
 */
export type Why = "silent" | "trouble" | "robots" | "blocked" | "gone" | "moved" | "js" | "pdf" | "unreadable" | "stumbled";

const PASSING: ReadonlySet<string> = new Set<Why>(["silent", "trouble", "blocked"]);
/** So many looks running before a failure that often passes by itself is news. The others are news at once. */
export const GONE_AFTER = 3;
interface Failures {
  failures: number;
  why?: string;
  whysTold?: string[];
}
export interface Failed {
  why: Why;
  /** Looks running with this kind of failure. */
  inARow: number;
  /** Nobody has been told of it since the page last answered. */
  fresh?: true;
  to?: string;
}
/** One more failure: what to remember of it and what to tell. A page that was silent and now has moved starts again at one. */
export function failAgain(old: Failures, why: Why): { memory: Failures; failed: Failed } {
  const kindOf = (w: string) => (PASSING.has(w) ? "passing" : w);
  const kind = kindOf(why);
  const inARow = old.why === undefined || kindOf(old.why) === kind ? old.failures + 1 : 1;
  const told = old.whysTold ?? [];
  const fresh = !told.includes(kind) && (kind !== "passing" || inARow >= GONE_AFTER);
  const whysTold = fresh ? [...told, kind] : told;
  return { memory: { failures: inARow, why, ...(whysTold.length > 0 ? { whysTold } : {}) }, failed: { why, inARow, ...(fresh ? { fresh } : {}) } };
}

/**
 * A bot check, a login or a notice of works sent with "200 OK" in the page's place. It is short, and its title or first
 * lines say so. A login counts by its title only: many front pages have a login box above their own words.
 */
const WALL =
  /\b(?:access (?:is |has been )?(?:denied|forbidden)|akses (?:ditolak|dihalang)|attention required|(?:you have been|(?:web ?page|site|access|request)(?: is| has been)?) blocked|just a moment|pardon our interruption|request unsuccessful|requested url was rejected|checking (?:if the site connection is secure|your browser)|(?:human|security) verification|verify (?:that )?you are (?:a )?human|are you a (?:robot|human)|unusual traffic|too many requests|captcha|session (?:has )?(?:expired|timed out)|error establishing a database connection|(?:laman(?: web)?|portal|sistem)\b.{0,40}\b(?:penyelenggaraan|diselenggara))\b/i;
/** Only when the site speaks of itself: an office may be "temporarily unavailable" too, and that is news. */
const WORKS =
  /^(?:sorry[,.]? )?(?:(?:5\d\d )?service (?:temporarily )?unavailable|(?:(?:the|this|our) )?(?:site|web ?site|web ?page|page|portal|system|server) is (?:currently |temporarily )?(?:unavailable|down|(?:under|undergoing) (?:scheduled )?maintenance))\b/i;
const LOGIN = /^(?:please |sila )?(?:(?:log|sign)[ -]?in|(?:log|daftar) masuk)(?: (?:to|with|using|ke|untuk) .{1,80})?[.!:]?$/i;
const LONGEST_WALL = 2500;
function isWall(title: string, lines: string[]): boolean {
  if (lines.reduce((sum, l) => sum + l.length, 0) > LONGEST_WALL) return false;
  if (title.length <= 200 && title.split(/\s+[-|:\u2013\u2014\u00b7]\s+/).some((part) => LOGIN.test(part))) return true;
  return [title, ...lines.slice(0, 3)].some((l) => l.length <= 200 && (WALL.test(l) || WORKS.test(l)));
}

/** A server that says "not changed" by mistake would hide a change for ever: after this many days we read for ourselves. */
const BELIEVED_DAYS = 56;

export interface Known {
  finalUrl?: string;
  etag?: string;
  lastModified?: string;
  text?: string;
  /** The day its text was last read. */
  read?: string;
}
export type Reading =
  | { kind: "unchanged" }
  | {
      kind: "read";
      page: FinderPage;
      /** Left out for a PDF. */
      html?: string;
      /** Hardly any text: the page may need a browser. */
      shell: boolean;
      /** It looks like a bot check, a login or a notice of works, not like the page. */
      wall: boolean;
      /** What to remember of it. */
      known: Known;
    }
  | { kind: "failed"; why: Why; finalUrl?: string }
  /** Not asked: its host had fallen silent before. */
  | { kind: "skipped" };

export interface LookDeps {
  fetcher: ReturnType<typeof createFetcher>;
  /** Hosts we may visit. */
  isListed: (address: string) => boolean;
  /** Left out when this computer can't read PDFs. */
  pdfText?: PdfReader;
  today: string;
  /** Time or requests have run out. */
  out: () => boolean;
  now?: () => number;
}

export function whyFailed(r: { outcome: FetchOutcome | "not_pdf"; httpStatus?: number; silent?: true }): Why {
  if (r.silent || r.outcome === "timeout" || r.outcome === "network") return "silent";
  if (r.outcome === "robots" || r.outcome === "blocked") return r.outcome;
  if (r.httpStatus === 404 || r.httpStatus === 410) return "gone";
  return (r.httpStatus ?? 0) >= 500 ? "trouble" : "unreadable";
}

export async function readPage(url: string, before: Known | undefined, deps: LookDeps): Promise<Reading> {
  const { fetcher, pdfText, today } = deps;
  const believed = before?.text !== undefined && before.read !== undefined && daysBetween(before.read, today) <= BELIEVED_DAYS;
  const validators = believed ? { url: before.finalUrl ?? url, etag: before.etag, lastModified: before.lastModified } : undefined;
  const html = isPdf(url) ? undefined : await fetcher.page(url, validators);
  // Some PDFs hide behind an address like /download?id=3.
  if ((!html || html.outcome === "not_html") && !pdfText) return { kind: "failed", why: "pdf" };
  const reply = !html || html.outcome === "not_html" ? await fetcher.pdf(url, validators) : html;
  const { finalUrl = url, etag, lastModified } = reply;
  if (finalUrl !== url && !deps.isListed(finalUrl)) return { kind: "failed", why: "moved", finalUrl };
  if (reply.skipped) return { kind: "skipped" };
  if (reply.outcome === "unchanged") return { kind: "unchanged" };
  if (reply.outcome !== "ok") return { kind: "failed", why: whyFailed(reply), finalUrl };

  const at = { url, ...(finalUrl !== url ? { finalUrl } : {}) };
  const done = (title: string, lines: string[], shell: boolean, body?: string): Reading => ({
    kind: "read",
    page: { ...at, readOn: today, title, lines },
    ...(body === undefined ? {} : { html: body }),
    shell,
    wall: isWall(title, lines),
    known: { read: today, ...(at.finalUrl ? { finalUrl } : {}), ...(etag ? { etag } : {}), ...(lastModified ? { lastModified } : {}), text: fingerprintOf(lines.join("\n")) },
  });
  if ("bytes" in reply) {
    const lines = await pdfText!(reply.bytes!);
    return lines?.length ? done(lines[0]!.slice(0, 200), lines, false) : { kind: "failed", why: "pdf" };
  }
  const body = "body" in reply ? (reply.body ?? "") : "";
  const { title, lines, jsShell } = normalise(body);
  return done(title, lines, jsShell, body);
}

/** At most `size` pieces of work at once, in the order given. */
export async function atMost<T>(size: number, items: T[], work: (item: T) => Promise<void>): Promise<void> {
  const line = [...items];
  await Promise.all(
    Array.from({ length: Math.min(size, line.length) }, async () => {
      for (let item = line.shift(); item !== undefined; item = line.shift()) await work(item);
    }),
  );
}
