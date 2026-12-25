// The worry pages (src/content/pages/worries/): one shape for all, so a frightened reader always finds the next step in
// the same place, and their order on the index. Pure, so the tests can hold every page to it.
import { WORRY_PARTS, type PageData } from "./schemas";

export type WorryPart = (typeof WORRY_PARTS)[number];

/** The `##` headings of every worry page, in this order. */
export const WORRY_HEADINGS = ["Right now", "This week", "Whom to ask", "What the rule says", "What we don't know"] as const;
export type WorryHeading = (typeof WORRY_HEADINGS)[number];

export const PART_LABELS: Record<WorryPart, string> = {
  school: "School",
  status: "Status",
  work: "Work",
  money: "Money",
  health: "Health",
  safety: "Safety",
  home: "Home",
  heart: "Family and friends",
};

export interface WorryBody {
  /** What stands between the title and the first heading. */
  lead: string;
  sections: Record<WorryHeading, string>;
}

const FACT_LIST = /<!--\s*facts:[\s\S]*?-->/;
const withoutNotes = (text: string) => text.replace(/<!--(?!\s*facts:)[\s\S]*?-->/g, "");

/** How many steps the list has. Plain paragraphs may follow it; undefined when it doesn't come first, or isn't the only list. */
function countSteps(section: string): number | undefined {
  let steps = 0;
  let after = false; // past the list
  let blank = false;
  for (const line of section.split("\n")) {
    if (line.trim() === "") {
      blank = true;
      continue;
    }
    if (/^\d+[.)]\s+\S/.test(line)) {
      if (after) return undefined;
      steps++;
    } else if (steps === 0 || /^([-*+]\s|#|>)/.test(line)) return undefined;
    else if (blank && !/^\s{2,}/.test(line)) after = true;
    blank = false;
  }
  return steps;
}

/** Reads a page body and stops with the page's name when it hasn't the shape of a worry page. */
export function readWorry(body: string, page: string): WorryBody {
  const fail = (why: string): never => {
    throw new Error(`${page}: ${why}`);
  };
  const [top = "", ...rest] = withoutNotes(body.replace(/\r\n/g, "\n")).split(/^##[ \t]+/m);
  const title = /^\s*#[ \t]+.+(?:\n|$)/.exec(top);
  if (!title) return fail("a worry page starts with its title, as \"# ...\"");
  const lead = top.slice(title[0].length).trim();
  if (lead === "" || lead.startsWith("#")) fail("a lead must stand between the title and the first heading");

  const found = rest.map((s) => {
    const [heading = "", ...lines] = s.split("\n");
    return { heading: heading.trim(), text: lines.join("\n").trim() };
  });
  if (found.map((s) => s.heading).join("|") !== WORRY_HEADINGS.join("|"))
    fail(`its headings must be exactly: ${WORRY_HEADINGS.join(", ")}. Found: ${found.map((s) => s.heading).join(", ") || "none"}`);
  for (const s of found) if (s.text === "") fail(`"${s.heading}" is empty`);
  const sections = Object.fromEntries(found.map((s) => [s.heading, s.text])) as WorryBody["sections"];

  const steps = countSteps(sections["Right now"]);
  if (steps === undefined || steps < 1 || steps > 3) fail('"Right now" must open with a numbered list of one to three steps, its only list');
  if (!FACT_LIST.test(sections["What the rule says"])) fail('"What the rule says" needs at least one fact list');
  if ([lead, ...found.filter((s) => s.heading !== "What the rule says").map((s) => s.text)].some((t) => FACT_LIST.test(t)))
    fail('fact lists stand only under "What the rule says"');
  return { lead, sections };
}

/** The page body cut where something of ours comes in: before "Whom to ask" the messages, after it the link to the list. */
export function cutWorry(body: string): { upToWeek: string; whom: string; rules: string } {
  const [upToWeek = "", whom = "", ...rules] = body.replace(/\r\n/g, "\n").split(/^(?=##[ \t]+(?:Whom to ask|What the rule says)[ \t]*$)/m);
  return { upToWeek, whom, rules: rules.join("") };
}

export interface Worry {
  slug: string;
  title: string;
  part: WorryPart;
  danger: boolean;
  order: number;
}

export const worryRoute = (slug: string): string => `/resources/worries/${slug}/`;

/** The worry pages among the content pages, by their folder. */
export const isWorryFile = (filePath = ""): boolean => /pages[\\/]worries[\\/]/.test(filePath);

export function toWorry(page: Pick<PageData, "slug" | "title" | "order" | "worry">): Worry {
  if (!page.worry) throw new Error(`${page.slug}: a page in worries/ needs its "worry" field`);
  return { slug: page.slug, title: page.title, part: page.worry.part, danger: page.worry.danger, order: page.order ?? 99 };
}

export interface WorryGroup {
  part: WorryPart;
  label: string;
  worries: Worry[];
}

/** The worries by part, each part in its own order. A part without a page is left out. */
export function byPart(worries: Worry[]): WorryGroup[] {
  return WORRY_PARTS.map((part) => ({
    part,
    label: PART_LABELS[part],
    worries: worries.filter((w) => w.part === part).sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, "en")),
  })).filter((g) => g.worries.length > 0);
}

/** What to offer after a page: the rest of its part, or every other worry when it is alone there. */
export function otherWorries(worries: Worry[], slug: string): Worry[] {
  const others = byPart(worries).flatMap((g) => g.worries).filter((w) => w.slug !== slug);
  const part = worries.find((w) => w.slug === slug)?.part;
  const same = others.filter((w) => w.part === part);
  return same.length > 0 ? same : others;
}
