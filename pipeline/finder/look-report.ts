// The weekly look as one GitHub issue. Text and addresses from pages stand in code spans only.
import { formatDate } from "../../src/lib/dates";
import { NEW_DATE, type FactPageLook } from "./look-facts";
import type { LookResult } from "./look";
import { GONE_AFTER, type Why } from "./look-read";
import { address, code } from "./report";

const MOST_NEW = 10;
const MOST_NEW_A_SITE = 3;
const MOST_ROWS = 40;
const MOST_FINDINGS = 5;
/** Characters of a page's own words: one without a full stop would push everything else out of the report. */
const MOST_TITLE = 200;
const MOST_WORDS = 400;
const MOST_ALSO = 5;
/** GitHub takes 65,536 characters. */
const MOST_CHARACTERS = 60_000;
const REST = "`looks.json`";

const WHY: Record<Why, string> = {
  silent: "didn't answer",
  trouble: "has an error of its own",
  robots: "its robots.txt asks us to stay away",
  blocked: "turns our reader away",
  gone: "page not found",
  moved: "sends us on to another site",
  js: "needs a browser: open it by hand",
  pdf: "a PDF we can't read: open it by hand",
  unreadable: "can't be read: open it by hand",
  stumbled: "our own program tripped over it: tell whoever looks after it",
};

const list = (items: string[], most = MOST_ROWS): string => [...items.slice(0, most), ...(items.length > most ? [`- and ${items.length - most} more, in ${REST}`] : [])].join("\n");

const cut = (s: string, most: number) => (s.length > most ? `${s.slice(0, most)}…` : s);

const plainWhy = (why: string) => why.replace(/(?:, (?:on|by)|:)$/, "").replace(/ on$/, " on the page");

/** What an earlier look has told already, in one line a page: told every week in full, it would bury the news. */
function standing(pages: FactPageLook[], today: string): string[] {
  return pages.flatMap(({ url, slugs, findings }) =>
    slugs.flatMap((slug) => {
      const old = findings.filter((f) => f.slug === slug && f.since !== today);
      return old.length === 0 ? [] : [`- ${code(slug)}, ${address(url)}: ${[...new Set(old.map((f) => plainWhy(f.why)))].join("; ")}, since ${formatDate(old.map((f) => f.since).sort()[0]!)}`];
    }),
  );
}

function findings(pages: FactPageLook[], ofDates: boolean, today: string): string[] {
  return pages.flatMap(({ url, slugs, findings }) =>
    slugs.flatMap((slug) => {
      const mine = findings.filter((f) => f.slug === slug && f.since === today && (f.why === NEW_DATE) === ofDates);
      if (mine.length === 0) return [];
      const rows = mine.slice(0, MOST_FINDINGS).map((f) => {
        const why = plainWhy(f.why);
        const said = f.seen ?? f.quote;
        return `  - ${f.date ? `${why}, ${formatDate(f.date)}` : why}${said ? `: ${code(cut(said, MOST_WORDS))}` : f.date ? "" : " (open the page)"}`;
      });
      return [[`- [ ] ${code(slug)}, ${address(url)}`, ...rows, ...(mine.length > rows.length ? [`  - and ${mine.length - rows.length} more`] : [])].join("\n")];
    }),
  );
}

export function lookReport(r: LookResult): { body: string; changed: boolean } {
  const broken = findings(r.factPages, false, r.today);
  const announced = findings(r.factPages, true, r.today);
  const open = standing(r.factPages, r.today);
  const passed = r.passed.map((p) => `- [ ] ${code(p.slug)}: ${code(p.label)} was ${formatDate(p.date)}. Is there a next round? ${address(p.url)}`);

  const perSite = new Map<string, number>();
  const shown = r.looks.filter(({ site }) => {
    const n = (perSite.get(site) ?? 0) + 1;
    perSite.set(site, n);
    return n <= MOST_NEW_A_SITE;
  }).slice(0, MOST_NEW);
  const pages = shown.map(({ page, fact, but, also = [] }) =>
    [`- [ ] ${code(cut(page.title, MOST_TITLE) || "No title")}, ${address(page.finalUrl ?? page.url)}`, `  > ${code(cut(fact.quote, MOST_WORDS))}`, `  - But: ${but.quoted ? code(cut(but.but, MOST_WORDS)) : but.but}`, ...(also.length > 0 ? [`  - The same words stand on ${also.slice(0, MOST_ALSO).map(address).join(", ")}${also.length > MOST_ALSO ? ` and ${also.length - MOST_ALSO} more` : ""}`] : [])].join("\n"),
  );
  if (r.looks.length > shown.length) pages.push(`- and ${r.looks.length - shown.length} more, in ${REST}`);

  const failed = [
    ...r.factPages.flatMap((p) => (p.failed ? [{ ...p.failed, name: address(p.url) }] : [])),
    ...r.sites.flatMap((s) => (s.failed ? [{ ...s.failed, name: `the site ${code(s.id)}` }] : [])),
  ];
  const isGone = (f: (typeof failed)[number]) => f.why === "silent" && f.inARow >= GONE_AFTER;
  const told = (f: (typeof failed)[number]) => `${f.name}: ${isGone(f) ? `no answer ${f.inARow} looks running` : `${WHY[f.why]}${f.to ? `, ${address(f.to)}` : ""}`}`;
  const fresh = failed.filter((f) => f.fresh).map((f) => `- [ ] ${told(f)}`);
  const silent = failed.filter((f) => !f.fresh && !isGone(f)).map((f) => `- ${told(f)}`);
  const gone = failed.filter((f) => !f.fresh && isGone(f)).map((f) => `- ${told(f)}`);
  const byHand = r.byHand.map((p) => `- [ ] ${address(p.url)}: ${WHY[p.why]}`);

  const changed = broken.length + announced.length + passed.length + r.looks.length + byHand.length + fresh.length > 0;
  const learned = r.sites.filter((s) => s.first && !s.failed && !s.cut);
  const firsts = learned.filter((s) => !s.again).map((s) => code(s.id));
  const again = learned.filter((s) => s.again).map((s) => code(s.id));
  const cutShort = r.sites.filter((s) => s.cut).length;
  const waiting = r.sites.reduce((sum, s) => sum + s.waiting, 0);
  const section = (title: string, ...parts: string[]) => (parts.some(Boolean) ? [`## ${title}`, ...parts.filter(Boolean)] : []);

  const body = [
    `# The weekly look, ${formatDate(r.today)}`,
    changed ? "Nothing here is claimed and nothing on the site has changed: open each page and decide." : "Nothing new since the last look: no other fact has lost its quote, no date has passed, no new page is worth a look and no other page is out of reach.",
    ...section("1. Facts that may no longer stand", list(broken)),
    ...section("2. Dates passed or announced", list(announced), list(passed)),
    ...section("3. New pages worth a look", pages.join("\n"), byHand.length > 0 ? "New or changed, but our reader can't open them:" : "", list(byHand, MOST_NEW)),
    ...section("4. Told before and still so", list(open)),
    ...section("5. What we couldn't read", fresh.length > 0 ? "New on this list. Until it changes, a person has to watch these:" : "", list(fresh), silent.length > 0 && fresh.length > 0 ? "As before:" : "", list(silent), gone.length > 0 ? `Gone for ${GONE_AFTER} weeks?` : "", list(gone)),
    ...(firsts.length > 0 ? [`First look at ${firsts.length} ${firsts.length === 1 ? "site" : "sites"}, to learn what is there: ${firsts.join(", ")}.`] : []),
    ...(again.length > 0 ? [`Learned anew, so nothing on them counts as new this time (rebuilt, or their line in our list changed): ${again.join(", ")}.`] : []),
    ...(r.broken.length > 0 ? [`These memory files could not be read, so we started afresh there: ${r.broken.map(code).join(", ")}.`] : []),
    ...(r.factPagesLeft + cutShort + waiting > 0 ? [`Left for next time: ${r.factPagesLeft} pages behind facts, ${cutShort} sites, ${waiting} new pages.`] : []),
  ].join("\n\n");
  const last = `${r.minutes.toFixed(1)} minutes, ${r.requests} requests, ${(r.bytes / 1_000_000).toFixed(1)} MB.`;
  const short = body.length > MOST_CHARACTERS ? `${body.slice(0, body.lastIndexOf("\n", MOST_CHARACTERS))}\n\nThe rest is in ${REST}.` : body;
  return { body: `${short}\n\n${last}\n`, changed };
}
