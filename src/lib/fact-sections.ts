// Where a page's fact lists stand (HANDOFF §8). In a page body, a line `<!-- facts: slug-a, slug-b -->` is replaced
// by those facts; the rest stays Markdown. Pure text work, so the tests can hold every page to it.

export type BodyPart = { kind: "markdown"; markdown: string } | { kind: "facts"; slugs: string[] };

const LINE = /^[ \t]*<!--[ \t]*facts:(.*?)-->[ \t]*$/;
/** Anything that was meant as a fact list. Left over after the split, it would vanish from the page without a word. */
const MEANT = /<!--\s*facts\b/i;

/**
 * Splits a page body at its fact lists. `published` holds the slugs that may show: any other slug, a slug used twice on
 * the page, or a list we can't read stops the build with the page's name.
 */
export function splitFacts(body: string, page: string, published: ReadonlySet<string>): BodyPart[] {
  const parts: BodyPart[] = [];
  const seen = new Set<string>();
  let text: string[] = [];
  const flush = () => {
    const markdown = text.join("\n").trim();
    text = [];
    if (MEANT.test(markdown)) throw new Error(`${page}: a fact list must stand on a line of its own, as <!-- facts: slug-a, slug-b -->`);
    if (markdown) parts.push({ kind: "markdown", markdown });
  };
  for (const line of body.replace(/\r\n/g, "\n").split("\n")) {
    const list = LINE.exec(line)?.[1];
    if (list === undefined) {
      text.push(line);
      continue;
    }
    flush();
    const slugs = list.split(",").map((s) => s.trim());
    for (const slug of slugs) {
      if (!published.has(slug)) throw new Error(`${page}: "${slug}" is not a published fact`);
      if (seen.has(slug)) throw new Error(`${page}: the fact "${slug}" is on the page twice`);
      seen.add(slug);
    }
    parts.push({ kind: "facts", slugs });
  }
  flush();
  return parts;
}

/**
 * Fact slug → the route of its home page. A fact may stand on several pages: a topic or pathway page is its home before
 * any worry page, and among worry pages the first one is.
 */
export function factHomes(pages: { file: string; route: string; facts: string[] }[]): Map<string, string> {
  const isWorry = (file: string) => file.startsWith("worries/");
  const homes = new Map<string, string>();
  for (const { route, facts } of [...pages].sort((a, b) => Number(isWorry(a.file)) - Number(isWorry(b.file)) || a.file.localeCompare(b.file, "en")))
    for (const fact of facts) if (!homes.has(fact)) homes.set(fact, route);
  return homes;
}

/** The slugs a page shows as facts, in the order it names them. */
export const factsOn = (parts: BodyPart[]): string[] => parts.flatMap((p) => (p.kind === "facts" ? p.slugs : []));
