// The live parts of the site (programs, facts, policy items, the change log) for every page and feed.
// This is the only place pages and feeds get them from: each list has already been through the display
// rule (HANDOFF §6), so nothing a volunteer hasn't approved can reach a page, a feed or a calendar.
import { getCollection } from "astro:content";
import { CAMPUS_IDS, CAMPUSES, campusRoute } from "./campuses";
import { lastUsDay } from "./dates";
import { factHomes, factsOn, splitFacts } from "./fact-sections";
import { campusFacts, selectFacts, withApprovedDates } from "./facts";
import { selectPolicies, type PublishedPolicy } from "./policy";
import { selectPublished, type PublishedProgram } from "./program-directory";
import type { Fact, PILLARS } from "./schemas";
import { loadChecks } from "./state";
import { pageRoute, selectUpdates, type VisibleUpdate } from "./updates";

export type Pillar = (typeof PILLARS)[number];

/** A page as the ruled index names it. */
export interface IndexPage {
  title: string;
  hook: string;
  order: number;
  /** Root-relative (run it through `withBase`). */
  route: string;
}

export interface Pathway extends IndexPage {
  slug: string;
  pillar: Pillar;
}

export interface LiveData {
  /** The day the site was built, in the last US time zone ("YYYY-MM-DD"). */
  today: string;
  programs: PublishedProgram[];
  policies: PublishedPolicy[];
  updates: VisibleUpdate[];
  /** The published research facts, with the dates of approved programs where those are newer. */
  facts: Fact[];
  /** Fact slug → the route of the page that shows it (see `factHomes`). */
  factPages: ReadonlyMap<string, string>;
  /** The pathway pages, in their order. */
  pathways: Pathway[];
  /** The pathway and topic pages together, in their order: the hub home's index. */
  index: IndexPage[];
  /** Every page's title, by its route. */
  titles: Map<string, string>;
  /** True only on the dev server started with `npm run dev:fixtures`: the data is made up. */
  fixtureMode: boolean;
}

export async function loadLive(): Promise<LiveData> {
  const today = lastUsDay();
  let programs = (await getCollection("programs")).map((e) => e.data);
  let policies = (await getCollection("policy")).map((e) => e.data);
  let updates = (await getCollection("updates")).map((e) => e.data);
  let sources = (await getCollection("sources")).map((e) => e.data);
  let checks = loadChecks();
  const pages = await getCollection("pages");

  // Design review only: the dev server can show made-up data (`npm run dev:fixtures`).
  // `import.meta.env.DEV` is false in a build, so this branch and its import are removed from it.
  let fixtureMode = false;
  if (import.meta.env.DEV && process.env.NAMSA_FIXTURES === "1") {
    const fx = await import("./program-fixtures");
    programs = fx.withCurrentDeadlines(fx.loadFixturePrograms(), today);
    policies = fx.loadFixturePolicies();
    updates = fx.loadFixtureUpdates();
    sources = fx.loadFixtureSources();
    checks = fx.loadFixtureChecks();
    fixtureMode = true;
  }

  const shownPrograms = selectPublished(programs, checks);
  const shownPolicies = selectPolicies(policies, sources, checks);
  const facts = selectFacts((await getCollection("facts")).map((e) => e.data)).map((f) => withApprovedDates(f, shownPrograms.map((p) => p.program)));
  const inPages = (filePath = "") => filePath.replaceAll("\\", "/").replace(/^.*?content\/pages\//, "");
  const pageRoutes = new Map(pages.map((p) => [p.data.slug, pageRoute(inPages(p.filePath), p.data.slug)]));
  const pathways: Pathway[] = [];
  const index: IndexPage[] = [];
  const factsOnPages: Parameters<typeof factHomes>[0] = [];
  const published = new Set(facts.map((f) => f.slug));
  for (const { data, filePath, body } of pages) {
    const file = inPages(filePath);
    if (!/^(pathways|topics|worries)\//.test(file)) continue;
    const { slug, title, hook, order, pillar } = data;
    const route = pageRoute(file, slug);
    factsOnPages.push({ file, route, facts: factsOn(splitFacts(body ?? "", file, published)) });
    // The worry pages have an index of their own.
    if (file.startsWith("worries/")) continue;
    if (hook === undefined || order === undefined) throw new Error(`${file}: the hub home needs its hook and order`);
    index.push({ title, hook, order, route });
    if (pillar !== undefined) pathways.push({ slug, title, hook, order, route, pillar });
  }
  // A campus's page shows all of its facts, without naming them.
  for (const id of CAMPUS_IDS) {
    pageRoutes.set(id, campusRoute(id));
    factsOnPages.push({ file: `campus/${id}.md`, route: campusRoute(id), facts: campusFacts(facts, id).map((f) => f.slug) });
  }
  index.sort((a, b) => a.order - b.order);
  pathways.sort((a, b) => a.order - b.order);

  return {
    today,
    programs: shownPrograms,
    policies: shownPolicies,
    updates: selectUpdates(updates, {
      programs: new Set(shownPrograms.map((p) => p.program.slug)),
      policies: new Set(shownPolicies.map((p) => p.item.slug)),
      pages: pageRoutes,
    }),
    facts,
    factPages: factHomes(factsOnPages),
    pathways,
    index,
    titles: new Map([...pages.map((p) => [pageRoutes.get(p.data.slug)!, p.data.title] as const), ...CAMPUS_IDS.map((id) => [campusRoute(id), CAMPUSES[id].name] as const)]),
    fixtureMode,
  };
}
