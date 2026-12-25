// The weekly look as one GitHub issue. Text and addresses from pages stand in code spans only.
import { formatDate } from "../../src/lib/dates";
import { NEW_DATE, type FactPageLook } from "./look-facts";
import type { LookResult } from "./look";
import type { Why } from "./look-read";
import { address, code } from "./report";

const MOST_NEW = 10;
const MOST_NEW_A_SITE = 3;
const MOST_ROWS = 40;
const MOST_FINDINGS = 5;
/** Looks running without an answer before we ask whether a site is gone. */
const GONE_AFTER = 3;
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
};

const list = (items: string[], most = MOST_ROWS): string => [...items.slice(0, most), ...(items.length > most ? [`- and ${items.length - most} more, in ${REST}`] : [])].join("\n");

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
        return `  - ${f.date ? `${why}, ${formatDate(f.date)}` : why}${said ? `: ${code(said)}` : f.date ? "" : " (open the page)"}`;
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
  const pages = shown.map(({ page, fact, but }) =>
    [`- [ ] ${code(page.title || "No title")}, ${address(page.finalUrl ?? page.url)}`, `  > ${code(fact.quote)}`, `  - But: ${but.quoted ? code(but.but) : but.but}`].join("\n"),
  );
  if (r.looks.length > shown.length) pages.push(`- and ${r.looks.length - shown.length} more, in ${REST}`);

  const failed = [
    ...r.factPages.flatMap((p) => (p.failed ? [{ ...p.failed, name: address(p.url) }] : [])),
    ...r.sites.flatMap((s) => (s.failed ? [{ ...s.failed, to: undefined, name: `the site ${code(s.id)}` }] : [])),
  ];
  const isGone = (f: (typeof failed)[number]) => f.why === "silent" && f.inARow >= GONE_AFTER;
  const silent = failed.filter((f) => !isGone(f)).map((f) => `- ${f.name}: ${WHY[f.why]}${f.to ? `, ${address(f.to)}` : ""}`);
  const gone = failed.filter(isGone).map((f) => `- ${f.name}: no answer ${f.inARow} looks running`);

  const changed = broken.length + announced.length + passed.length + r.looks.length > 0;
  const firsts = r.sites.filter((s) => s.first && !s.failed && !s.cut).map((s) => code(s.id));
  const cut = r.sites.filter((s) => s.cut).length;
  const waiting = r.sites.reduce((sum, s) => sum + s.waiting, 0);
  const section = (title: string, ...parts: string[]) => (parts.some(Boolean) ? [`## ${title}`, ...parts.filter(Boolean)] : []);

  const body = [
    `# The weekly look, ${formatDate(r.today)}`,
    changed ? "Nothing here is claimed and nothing on the site has changed: open each page and decide." : "Nothing new since the last look: no other fact has lost its quote, no date has passed and no new page is worth a look.",
    ...section("1. Facts that may no longer stand", list(broken)),
    ...section("2. Dates passed or announced", list(announced), list(passed)),
    ...section("3. New pages worth a look", pages.join("\n")),
    ...section("4. Told before and still so", list(open)),
    ...section("5. What we couldn't read", list(silent), gone.length > 0 ? `Gone for ${GONE_AFTER} weeks?` : "", list(gone)),
    ...(firsts.length > 0 ? [`First look at ${firsts.length} ${firsts.length === 1 ? "site" : "sites"}, to learn what is there: ${firsts.join(", ")}.`] : []),
    ...(r.broken.length > 0 ? [`These memory files could not be read, so we started afresh there: ${r.broken.map(code).join(", ")}.`] : []),
    ...(r.factPagesLeft + cut + waiting > 0 ? [`Left for next time: ${r.factPagesLeft} pages behind facts, ${cut} sites, ${waiting} new pages.`] : []),
  ].join("\n\n");
  const last = `${r.minutes.toFixed(1)} minutes, ${r.requests} requests, ${(r.bytes / 1_000_000).toFixed(1)} MB.`;
  const short = body.length > MOST_CHARACTERS ? `${body.slice(0, body.lastIndexOf("\n", MOST_CHARACTERS))}\n\nThe rest is in ${REST}.` : body;
  return { body: `${short}\n\n${last}\n`, changed };
}
