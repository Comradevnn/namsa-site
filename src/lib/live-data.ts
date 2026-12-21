// The live parts of the site (programs, policy items, the change log) for every page and feed.
// This is the only place pages and feeds get them from: each list has already been through the display
// rule (HANDOFF §6), so nothing a volunteer hasn't approved can reach a page, a feed or a calendar.
import { getCollection } from "astro:content";
import { lastUsDay } from "./dates";
import { selectPolicies, type PublishedPolicy } from "./policy";
import { selectPublished, type PublishedProgram } from "./program-directory";
import type { PILLARS } from "./schemas";
import { loadChecks } from "./state";
import { pageRoute, selectUpdates, type VisibleUpdate } from "./updates";

export type Pillar = (typeof PILLARS)[number];

export interface Pathway {
  slug: string;
  title: string;
  hook: string;
  order: number;
  pillar: Pillar;
}

export interface LiveData {
  /** The day the site was built, in the last US time zone ("YYYY-MM-DD"). */
  today: string;
  programs: PublishedProgram[];
  policies: PublishedPolicy[];
  updates: VisibleUpdate[];
  /** The six pathway pages, in their order. */
  pathways: Pathway[];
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
  const pageRoutes = new Map(
    pages.map((p) => [p.data.slug, pageRoute((p.filePath ?? "").replaceAll("\\", "/").replace(/^.*?content\/pages\//, ""), p.data.slug)]),
  );
  const pathways = pages
    .filter((p) => (p.filePath ?? "").replaceAll("\\", "/").includes("/pathways/"))
    .flatMap(({ data: { slug, title, hook, order, pillar } }) =>
      hook !== undefined && order !== undefined && pillar !== undefined ? [{ slug, title, hook, order, pillar }] : [],
    )
    .sort((a, b) => a.order - b.order);

  return {
    today,
    programs: shownPrograms,
    policies: shownPolicies,
    updates: selectUpdates(updates, {
      programs: new Set(shownPrograms.map((p) => p.program.slug)),
      policies: new Set(shownPolicies.map((p) => p.item.slug)),
      pages: pageRoutes,
    }),
    pathways,
    fixtureMode,
  };
}
