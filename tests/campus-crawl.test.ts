import { describe, expect, it } from "vitest";
import { LIMITS, onOwnHost } from "../pipeline/finder/campus-crawl";
import { campusesSchema, campusSchema, insideCampus, pickCampuses } from "../pipeline/finder/campus-list";
import { ENOUGH, scoreCampusLink } from "../pipeline/finder/campus-topics";
import { campus, outcomes, page, TODAY, walk, type Held } from "./campus-world";

const INTL = "https://intl.example.edu";
const HOUSING = "https://housing.example.edu";
const front = (links: Record<string, string> = {}): Record<string, Held> => ({
  "https://www.example.edu/": page("Example University"),
  [`${INTL}/`]: page("International Office", [], links),
  [`${HOUSING}/`]: page("Housing"),
});

describe("the list of campuses", () => {
  it("refuses an office outside the domain, no office at all, and a stray field", () => {
    expect(campusSchema.safeParse(campus).success).toBe(true);
    expect(campusSchema.safeParse({ ...campus, offices: { housing: "https://housing.other.edu/" } }).success).toBe(false);
    expect(campusSchema.safeParse({ ...campus, also: ["other.edu"], offices: { housing: "https://housing.other.edu/" } }).success).toBe(true);
    expect(campusSchema.safeParse({ ...campus, offices: {} }).success).toBe(false);
    expect(campusSchema.safeParse({ ...campus, offices: { parking: `${INTL}/` } }).success).toBe(false);
    expect(campusSchema.safeParse({ ...campus, id: "../up" }).success).toBe(false);
    expect(campusesSchema.safeParse([campus, campus]).success).toBe(false);
  });
  it("knows its own hosts", () => {
    expect(insideCampus("https://a.b.example.edu/x", campus)).toBe(true);
    for (const url of ["https://notexample.edu/", "https://example.edu.evil.com/", "https://example.edu:8080/", "javascript:1"]) expect(insideCampus(url, campus)).toBe(false);
  });
  it("says what there is when the id is missing or unknown", () => {
    for (const ids of [[], ["nowhere"]]) {
      const picked = pickCampuses(ids, [campus]);
      expect("problem" in picked && picked.problem).toMatch(/On the list: example[\s\S]*"domain"/);
    }
    expect(pickCampuses(["example"], [campus])).toEqual({ campuses: [campus] });
  });
});

describe("the walk", () => {
  it("keeps to the campus's domains, also through a redirect", async () => {
    const w = await walk({ ...front({ "https://elsewhere.org/cpt": "CPT", "/cpt": "CPT", "/away-opt": "OPT" }), [`${INTL}/cpt`]: page("CPT"), [`${INTL}/away-opt`]: { to: "https://elsewhere.org/opt" } });
    expect(w.asked.filter((u) => u.includes("elsewhere"))).toEqual([]);
    expect(outcomes(w)).toMatchObject({ [`${INTL}/cpt`]: "read", [`${INTL}/away-opt`]: "moved" });
  });

  it("never tries a refusal with the browser", async () => {
    const browsed: string[] = [];
    const w = await walk(
      { ...front({ "/cpt": "CPT", "/private/opt": "OPT" }), [`${INTL}/robots.txt`]: { raw: "User-agent: *\nDisallow: /private/" }, [`${INTL}/cpt`]: { status: 403 }, [`${HOUSING}/robots.txt`]: { raw: "User-agent: *\nDisallow: /" } },
      { browser: async (url) => (browsed.push(url), { url, outcome: "ok", body: "<p>no</p>", fetcher: "browser" }) },
    );
    expect(outcomes(w)).toMatchObject({ [`${INTL}/cpt`]: "blocked", [`${INTL}/private/opt`]: "robots", [`${HOUSING}/`]: "robots" });
    expect(browsed).toEqual([]);
    expect(w.asked).not.toContain(`${INTL}/private/opt`);
  });

  it("opens an empty 202 in the browser, and keeps the address we asked for", async () => {
    const body = `<title>Winter break</title><main><p>${"The halls close in December. ".repeat(20)}</p></main>`;
    const w = await walk(
      { ...front({ [`${HOUSING}/winter-break`]: "Winter break housing" }), [`${HOUSING}/winter-break`]: { to: `${HOUSING}/winter-break?challenge=abc` }, [`${HOUSING}/winter-break?challenge=abc`]: { raw: "", status: 202 } },
      { browser: async (url) => ({ url, finalUrl: `${url}?challenge=abc`, outcome: "ok", httpStatus: 200, body, fetcher: "browser" }) },
    );
    expect(w.pages.find((p) => p.title === "Winter break")).toMatchObject({ url: `${HOUSING}/winter-break` });
    expect(w.pages.find((p) => p.title === "Winter break")).not.toHaveProperty("finalUrl");
  });

  it("gives a refusal in the browser no second way", async () => {
    const w = await walk({ ...front({ "/cpt": "CPT" }), [`${INTL}/cpt`]: { raw: "", status: 202 } }, { browser: async (url) => ({ url, outcome: "blocked", httpStatus: 403, fetcher: "browser" }) });
    expect(outcomes(w)[`${INTL}/cpt`]).toBe("blocked");
  });

  it("reads a map on another host as our own paths, and never visits that host for pages", async () => {
    const map = "https://maps.elsewhere.app/sitemap.xml";
    const w = await walk({
      ...front(),
      [`${INTL}/robots.txt`]: { raw: `User-agent: *\nAllow: /\nSitemap: ${map}` },
      [map]: { raw: "<urlset><url><loc>https://maps.elsewhere.app/page/f-1-cpt</loc></url></urlset>" },
      [`${INTL}/page/f-1-cpt`]: page("CPT"),
    });
    expect(outcomes(w)[`${INTL}/page/f-1-cpt`]).toBe("read");
    expect(w.asked.filter((u) => u.includes("elsewhere")).sort()).toEqual(["https://maps.elsewhere.app/robots.txt", map]);
    expect(onOwnHost("https://maps.elsewhere.app/a?b=1", INTL, campus)).toBe(`${INTL}/a?b=1`);
    expect(onOwnHost("https://catalog.example.edu/a", INTL, campus)).toBe("https://catalog.example.edu/a");
  });

  it("gives every topic its turn, and keeps to the limits per host and topic", async () => {
    const held = front({
      ...Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`https://fund${i % 2}.example.edu/travel-grants-${i}`, `Travel grants ${i}`])),
      "/cpt": "CPT", "/tax": "Tax help", [`${HOUSING}/winter-break`]: "Winter break housing",
    });
    for (let i = 0; i < 60; i++) held[`https://fund${i % 2}.example.edu/travel-grants-${i}`] = page(`Travel grants ${i}`);
    const w = await walk({ ...held, [`${INTL}/cpt`]: page("CPT"), [`${INTL}/tax`]: page("Tax"), [`${HOUSING}/winter-break`]: page("Winter break") });
    const order = w.visits.map((v) => v.purpose);
    for (const topic of ["cpt", "tax", "winter"] as const) expect(order.indexOf(topic)).toBeLessThan(12);
    const money = w.visits.filter((v) => v.purpose === "study-money");
    expect(money.length).toBeLessThanOrEqual(LIMITS.topic);
    for (const host of ["fund0", "fund1"]) expect(money.filter((v) => v.url.includes(host)).length).toBeLessThanOrEqual(LIMITS.topicAHost);
    expect(money.length).toBeGreaterThan(8);
  });

  it("stops when the time is up, with what it has", async () => {
    let asked = 0;
    const w = await walk(front({ "/cpt": "CPT", "/opt": "OPT", "/tax": "Tax" }), { out: () => ++asked > 6 });
    expect(w.cut).toBe(true);
    expect(w.visits.length).toBeLessThan(6);
  });

  it("asks at most two pages a second of the whole campus", async () => {
    const w = await walk({ ...front({ "/cpt": "CPT" }), [`${INTL}/cpt`]: page("CPT") });
    expect(w.waits.length).toBeGreaterThanOrEqual(4);
    expect(new Set(w.waits)).toEqual(new Set([500]));
  });

  it("slows down at a 429 and tries that page once more at the end", async () => {
    let first = true;
    const w = await walk({ ...front({ "/cpt": "CPT", "/tax": "Tax" }), [`${INTL}/tax`]: page("Tax"), [`${INTL}/cpt`]: () => (first ? ((first = false), { status: 429 }) : page("CPT")) });
    expect(w.asked.filter((u) => u === `${INTL}/cpt`)).toHaveLength(2);
    expect(w.asked.lastIndexOf(`${INTL}/cpt`)).toBeGreaterThan(w.asked.indexOf(`${INTL}/tax`));
    expect(outcomes(w)[`${INTL}/cpt`]).toBe("read");
    expect(w.waits).toContain(2500);
    expect(w.waits).toContain(10_000);
  });

  it("stops after five of them and lists what was left", async () => {
    const hosts = Array.from({ length: 12 }, (_, i) => `https://office${i}.example.edu/cpt-${i}`);
    const w = await walk({ ...front(Object.fromEntries(hosts.map((u, i) => [u, `CPT ${i}`]))), ...Object.fromEntries(hosts.map((u) => [u, { status: 429 }])) });
    // Pages already on their way at the first one still come in.
    expect(w.asked.filter((u) => /\/cpt-/.test(u)).length).toBeLessThanOrEqual(8);
    expect(w.visits.filter((v) => v.outcome === "slow").length).toBeGreaterThanOrEqual(5);
    expect(new Set(w.asked.filter((u) => /\/cpt-/.test(u))).size).toBe(w.asked.filter((u) => /\/cpt-/.test(u)).length);
  });

  it("leaves a host alone after three refusals in a row", async () => {
    const links = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`https://closed.example.edu/cpt-${i}`, `CPT ${i}`]));
    const w = await walk({ ...front(links), ...Object.fromEntries(Object.keys(links).map((u) => [u, { status: 403 }])) });
    expect(w.asked.filter((u) => u.includes("closed") && !u.endsWith("robots.txt")).length).toBeLessThanOrEqual(4);
  });
});

describe("the score of a link", () => {
  const score = (url: string, text: string, office?: "international" | "housing") => scoreCampusLink({ url, text, from: `${INTL}/` }, { office, from: new Set(), today: TODAY });
  it("counts the words of its text and its address, and takes off for lists, old news and staff", () => {
    expect(score(`${INTL}/students/cpt`, "CPT", "international").cpt).toBeGreaterThan(ENOUGH * 2);
    expect(score(`${INTL}/news/2023/cpt`, "CPT", "international").cpt ?? 0).toBeLessThan(ENOUGH * 2);
    expect(score("https://law.example.edu/a-levels", "Hello").cpt).toBeUndefined();
    expect(score(`${INTL}/insurance/opt-out`, "Opt out of insurance", "international").opt).toBeUndefined();
  });
});
