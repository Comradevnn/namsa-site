// From the pages of one campus to its sheet: the sentences, what to open by hand, and what is different from last time.
// Our own words on it are labels. It claims nothing about who may have what.
import { formatDate } from "../../src/lib/dates";
import { safeUrl } from "../fetch";
import { toUnits } from "../sentences";
import { chooseSentences, type SheetPage } from "./campus-choose";
import type { Visit, Walk } from "./campus-crawl";
import type { Campus } from "./campus-list";
import type { ByHand, News, Saved, Sheet } from "./campus-store";
import { RULES, TOPICS, type Topic } from "./campus-topics";
import { pageKey } from "./frontier";
import { address, code } from "./report";
import type { FinderPage } from "./types";

const WHY: Partial<Record<Visit["outcome"], string>> = {
  robots: "its robots.txt asks us to stay away",
  blocked: "it turned our reader away",
  slow: "it asked us to slow down",
  empty: "no text came, not even in a browser",
  pdf: "a PDF our reader can't open",
  unreadable: "our reader can't read it",
  silent: "it didn't answer",
  trouble: "it has an error of its own",
};
const LOST: Partial<Record<Visit["outcome"], string>> = { gone: "page not found: this address on our own list is old", moved: "it sends us on to another site" };
const ALIKE = 0.6;

const at = (p: FinderPage) => p.finalUrl ?? p.url;
const keysOf = (p: { url: string; finalUrl?: string }) => [...new Set([pageKey(p.url), pageKey(p.finalUrl ?? p.url)])];
const byKey = <T extends { url: string; finalUrl?: string }>(list: T[]) => new Map(list.flatMap((p) => keysOf(p).map((k) => [k, p] as const)));

function byHand(visits: Visit[]): ByHand[] {
  return visits.flatMap(({ url, text, purpose, outcome }) => {
    const why = WHY[outcome] ?? (purpose === "start" ? LOST[outcome] : undefined);
    const topic = purpose === "start" ? "Front pages" : purpose === "again" ? "On the last sheet" : RULES[purpose].label;
    return why ? [{ url, text, why, topic }] : [];
  });
}

const tokens = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
/** 1 for the same words, 0 for none in common. */
export function likeness(a: string, b: string): number {
  const left = tokens(a);
  const right = tokens(b);
  const count = new Map<string, number>();
  for (const t of left) count.set(t, (count.get(t) ?? 0) + 1);
  let common = 0;
  for (const t of right) {
    const n = count.get(t) ?? 0;
    if (n > 0) common++;
    count.set(t, n - 1);
  }
  return left.length + right.length === 0 ? 0 : (2 * common) / (left.length + right.length);
}

const unitsOf = (p: FinderPage) => new Set(toUnits(p.lines).map((u) => u.text));

function compare({ sheet, log, pages: lastPages }: Saved, topics: Sheet["topics"], walk: Walk, notRead: FinderPage[]): News {
  const last = sheet!;
  const before = byKey(lastPages);
  const known = new Set([...(log?.seen ?? []).map(pageKey), ...(log?.visits ?? []).flatMap(keysOf)]);
  const now = byKey(walk.pages);
  const visits = byKey(walk.visits);
  const units = new Map<FinderPage, Set<string>>();
  const textOf = (p: FinderPage) => units.get(p) ?? units.set(p, unitsOf(p)).get(p)!;
  const anywhere = (text: string) => walk.pages.some((p) => textOf(p).has(text));
  const kept = new Set(notRead.flatMap(keysOf));
  const news: News = { since: last.made, added: [], changed: [], gone: [], firstRead: [], notRead: notRead.map(at) };

  const onLast = Object.values(last.topics).flatMap((list) => list.flatMap((p) => p.sentences.map((s) => ({ url: p.url, text: s.text }))));
  const told = new Set<string>();
  for (const { url, text } of onLast) {
    const key = pageKey(url);
    if (kept.has(key)) continue;
    const page = now.get(key);
    if (page ? textOf(page).has(text) : anywhere(text)) continue;
    if (!page) {
      news.gone.push({ url, text, why: visits.get(key)?.outcome === "gone" ? "page not found" : "no longer on the page" });
      continue;
    }
    const old = before.get(key);
    const fresh = [...textOf(page)].filter((t) => !told.has(t) && !(old && textOf(old).has(t)));
    const best = fresh.map((t) => ({ t, like: likeness(text, t) })).sort((a, b) => b.like - a.like)[0];
    if (best && best.like >= ALIKE) {
      told.add(best.t);
      news.changed.push({ url, was: text, now: best.t });
    } else news.gone.push({ url, text, why: "no longer on the page" });
  }

  const had = new Set(onLast.map((s) => s.text));
  for (const topic of TOPICS) {
    for (const page of topics[topic]) {
      const old = before.get(pageKey(page.url));
      if (page.notRead) continue;
      if (!old && known.has(pageKey(page.url))) {
        const entry = news.firstRead.find((f) => f.url === page.url);
        if (entry) entry.sentences += page.sentences.length;
        else news.firstRead.push({ url: page.url, sentences: page.sentences.length });
        continue;
      }
      for (const { text } of page.sentences) {
        if (had.has(text) || told.has(text) || (old && textOf(old).has(text))) continue;
        news.added.push({ topic, url: page.url, text, newPage: !old });
      }
    }
  }
  return news;
}

export interface Run {
  walk: Walk;
  today: string;
  minutes: number;
  requests: number;
}

/** The pages of the last sheet, read first in the next run. */
export function lastSheetPages({ sheet, pages }: Saved): FinderPage[] {
  if (!sheet) return [];
  const on = new Set(Object.values(sheet.topics).flatMap((list) => list.map((p) => pageKey(p.url))));
  return pages.filter((p) => keysOf(p).some((k) => on.has(k)));
}

const linesOnSheet = (topics: Sheet["topics"]) => Object.values(topics).flatMap((list) => list.flatMap((p) => p.sentences.map((s) => s.text)));
const nothingFor = (topics: Sheet["topics"]): Topic[] => TOPICS.filter((t) => topics[t].length === 0);

/** The new sheet and the pages behind it. A page that wasn't reached keeps its place with its old text and day. */
export function makeSheet(campus: Pick<Campus, "id" | "name" | "offices">, run: Run, saved: Saved): { sheet: Sheet; pages: FinderPage[] } {
  const { walk, today, minutes, requests } = run;
  const settled = new Set([...walk.pages.flatMap(keysOf), ...walk.visits.filter((v) => ["read", "same", "gone"].includes(v.outcome)).flatMap((v) => keysOf(v))]);
  const notRead = lastSheetPages(saved).filter((p) => !keysOf(p).some((k) => settled.has(k)));
  const pages: SheetPage[] = [...walk.pages, ...notRead.map((p) => ({ ...p, notRead: true as const }))];
  const topics = chooseSentences(pages, today, new Set(saved.sheet ? linesOnSheet(saved.sheet.topics) : []), campus.offices);
  return {
    sheet: {
      id: campus.id,
      name: campus.name,
      made: today,
      minutes,
      requests,
      pagesRead: walk.pages.length,
      sentences: linesOnSheet(topics).length,
      cut: walk.cut,
      topics,
      byHand: byHand(walk.visits),
      nothing: nothingFor(topics),
      ...(saved.sheet ? { news: compare(saved, topics, walk, notRead) } : {}),
    },
    pages: [...walk.pages, ...notRead],
  };
}

/** The sheet once more from the saved pages, without the web. */
export function remakeSheet(campus: Pick<Campus, "offices">, { sheet, log, pages }: Saved): Sheet | undefined {
  if (!sheet || pages.length === 0) return undefined;
  const old = new Set(Object.values(sheet.topics).flatMap((list) => list.filter((p) => p.notRead).map((p) => pageKey(p.url))));
  const all = pages.map((p): SheetPage => (keysOf(p).some((k) => old.has(k)) ? { ...p, notRead: true } : p));
  const topics = chooseSentences(all, sheet.made, new Set(linesOnSheet(sheet.topics)), campus.offices);
  // A sheet from before pages could be "read for the first time" has no list of them.
  const news = sheet.news && { ...sheet.news, firstRead: sheet.news.firstRead ?? [] };
  return { ...sheet, ...(news ? { news } : {}), topics, sentences: linesOnSheet(topics).length, nothing: nothingFor(topics), byHand: byHand(log?.visits ?? []) };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const isNothingNew = (n: News) => n.added.length + n.changed.length + n.gone.length === 0;
const LABEL_NOTE = "Every sentence below is copied from the page named above it. Open the page before using one.";
const summary = (s: Sheet) =>
  `${formatDate(s.made)}. ${plural(s.pagesRead, "page")} read, ${plural(s.sentences, "sentence")}, ${plural(s.requests, "request")}, ${s.minutes} min.${s.cut ? " The time was up before every link was tried." : ""}`;

export function newsMarkdown(sheet: Sheet, heading = "#"): string {
  const { news } = sheet;
  const parts = [`${heading} ${sheet.name}: what is new`];
  if (!news) parts.push("This is the first sheet, so there is nothing to compare it with.");
  else {
    parts.push(isNothingNew(news) ? `Nothing new since ${formatDate(news.since)}.` : `Since ${formatDate(news.since)}:`);
    const list = (title: string, items: string[]) => void (items.length > 0 && parts.push(`${heading}# ${title}`, items.join("\n")));
    list("New", news.added.map((n) => `- ${code(n.text)}\n  ${RULES[n.topic].label}, ${address(n.url)}${n.newPage ? ", a page that wasn't there last time" : ""}`));
    list("Changed", news.changed.map((n) => `- was ${code(n.was)}\n  now ${code(n.now)}\n  ${address(n.url)}`));
    list("Gone", news.gone.map((n) => `- ${code(n.text)}\n  ${n.why}, ${address(n.url)}`));
    list("Read for the first time, though it was there before", news.firstRead.map((f) => `- ${address(f.url)}, ${plural(f.sentences, "sentence")} on the sheet`));
    list("Not read this time", news.notRead.map((u) => `- ${address(u)}`));
  }
  return `${parts.join("\n\n")}\n`;
}

export function sheetMarkdown(sheet: Sheet): string {
  const parts = [`# ${sheet.name}`, summary(sheet), LABEL_NOTE];
  if (sheet.news) parts.push(newsMarkdown(sheet, "##").trimEnd());
  for (const topic of TOPICS) {
    if (sheet.topics[topic].length === 0) continue;
    parts.push(`## ${RULES[topic].label}`);
    for (const page of sheet.topics[topic]) {
      parts.push(`### ${code(page.title)}\n${address(page.url)}, read ${formatDate(page.readOn)}${page.notRead ? ", not read this time" : ""}`);
      parts.push(page.sentences.map((s) => `${s.context ? `- (context: ${code(s.context)})\n  ` : "- "}${code(s.text)}`).join("\n"));
    }
  }
  parts.push("## Refused us, open by hand");
  parts.push(sheet.byHand.map((h) => `- ${address(h.url)}${h.text ? ` (${code(h.text)})` : ""}: ${h.why}. ${h.topic}`).join("\n") || "None.");
  parts.push("## Nothing found for", sheet.nothing.map((t) => `- ${RULES[t].label}`).join("\n") || "Every topic has a sentence.");
  return `${parts.join("\n\n")}\n`;
}

export const escaped = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const link = (url: string, text = url) => (safeUrl(url) ? `<a href="${escaped(url)}" rel="noopener noreferrer">${escaped(text)}</a>` : escaped(text));

const STYLE = `:root{color-scheme:light dark}body{font:1rem/1.55 system-ui,sans-serif;max-width:52rem;margin:0 auto;padding:1rem;overflow-wrap:anywhere}
h2{margin-top:2.5rem;border-top:2px solid;padding-top:.75rem}h3{margin-bottom:.25rem}li{margin:.5rem 0}nav ul{columns:16rem;padding-left:1.25rem}
.note{font-size:.9rem;margin:.1rem 0}.context{display:block;font-size:.9rem;font-style:italic}a:focus-visible{outline:3px solid;outline-offset:2px}`;

export function sheetHtml(sheet: Sheet): string {
  const topics = TOPICS.filter((t) => sheet.topics[t].length > 0);
  const count = (t: Topic) => sheet.topics[t].reduce((n, p) => n + p.sentences.length, 0);
  const items = (list: string[]) => `<ul>\n${list.map((l) => `<li>${l}</li>`).join("\n")}\n</ul>`;
  const parts: string[] = [`<h1>${escaped(sheet.name)}</h1>`, `<p>${escaped(summary(sheet))}</p>`, `<p>${LABEL_NOTE}</p>`];
  const { news } = sheet;
  parts.push(
    `<nav aria-label="Topics">${items([
      ...(news ? [`<a href="#news">What is new</a>`] : []),
      ...topics.map((t) => `<a href="#${t}">${escaped(RULES[t].label)}</a> (${count(t)})`),
      `<a href="#by-hand">Refused us, open by hand</a> (${sheet.byHand.length})`,
      `<a href="#nothing">Nothing found for</a> (${sheet.nothing.length})`,
    ])}</nav>`,
  );
  if (news) {
    parts.push(`<h2 id="news">What is new</h2>`, `<p>${isNothingNew(news) ? "Nothing new since" : "Since"} ${formatDate(news.since)}${isNothingNew(news) ? "." : ":"}</p>`);
    if (news.added.length > 0) parts.push("<h3>New</h3>", items(news.added.map((n) => `${escaped(n.text)}<p class="note">${escaped(RULES[n.topic].label)}, ${link(n.url)}${n.newPage ? ", a page that wasn&#39;t there last time" : ""}</p>`)));
    if (news.changed.length > 0) parts.push("<h3>Changed</h3>", items(news.changed.map((n) => `Was: ${escaped(n.was)}<br>Now: ${escaped(n.now)}<p class="note">${link(n.url)}</p>`)));
    if (news.gone.length > 0) parts.push("<h3>Gone</h3>", items(news.gone.map((n) => `${escaped(n.text)}<p class="note">${n.why}, ${link(n.url)}</p>`)));
    if (news.firstRead.length > 0) parts.push("<h3>Read for the first time, though it was there before</h3>", items(news.firstRead.map((f) => `${link(f.url)}, ${plural(f.sentences, "sentence")} on the sheet`)));
    if (news.notRead.length > 0) parts.push("<h3>Not read this time</h3>", items(news.notRead.map((u) => link(u))));
  }
  for (const topic of topics) {
    parts.push(`<h2 id="${topic}">${escaped(RULES[topic].label)}</h2>`);
    for (const page of sheet.topics[topic]) {
      parts.push(`<h3>${link(page.url, page.title)}</h3>`, `<p class="note">${escaped(page.url)}<br>Read ${formatDate(page.readOn)}${page.notRead ? ", not read this time" : ""}</p>`);
      parts.push(items(page.sentences.map((s) => `${s.context ? `<span class="context">Context: ${escaped(s.context)}</span>` : ""}${escaped(s.text)}`)));
    }
  }
  parts.push(`<h2 id="by-hand">Refused us, open by hand</h2>`, sheet.byHand.length > 0 ? items(sheet.byHand.map((h) => `${link(h.url, h.text || h.url)}: ${escaped(h.why)}<p class="note">${escaped(h.url)}<br>${escaped(h.topic)}</p>`)) : "<p>None.</p>");
  parts.push(`<h2 id="nothing">Nothing found for</h2>`, sheet.nothing.length > 0 ? items(sheet.nothing.map((t) => escaped(RULES[t].label))) : "<p>Every topic has a sentence.</p>");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="robots" content="noindex">
<title>${escaped(sheet.name)}: what its pages say</title>
<style>${STYLE}</style>
</head>
<body>
<main>
${parts.join("\n")}
</main>
</body>
</html>
`;
}
