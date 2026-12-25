// The weekly look against a web that misbehaves (third round, S3): written by somebody who didn't build it, before reading
// its own tests. Every case is about what happens from one week to the next.
import { truncateSync, statSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { lookReport } from "../pipeline/finder/look-report";
import { A, F, fact, filler, memoryFile, memoryOf, run, site, sitemap, welcome, World } from "./look-world";

const WEEKS = ["2027-02-01", "2027-02-08", "2027-02-15", "2027-02-22", "2027-03-01", "2027-03-08"];
const page = (body: string, title = "Example") => ({ raw: `<title>${title}</title><main>${body}</main>`, type: "text/html" });
const map = `${A}/sitemap.xml`;
const news = (r: Awaited<ReturnType<typeof run>>) => r.looks.map((l) => l.page.url);
const found = (r: Awaited<ReturnType<typeof run>>) => r.factPages.flatMap((p) => p.findings);

const CHECK = page(
  `<h1>Attention Required!</h1><h2>Sorry, you have been blocked</h2><p>You are unable to access this website.</p><h2>Why have I been blocked?</h2>
  <p>This website is using a security service to protect itself from online attacks. The action you just performed triggered the security solution. There are several actions that could trigger this block including submitting a certain word or phrase, a SQL command or malformed data.</p>
  <h2>What can I do to resolve this?</h2><p>You can email the site owner to let them know you were blocked. Please include what you were doing when this page came up and the Ray ID found at the bottom of this page.</p>`,
  "Attention Required!",
);
const LOGIN = page(
  `<h1>Sign in</h1><p>Please sign in to continue. Use your organisation account to open this page.</p><p>Forgot your password? Contact the service desk between nine and five on working days, and have your staff or student number ready so that we can find your account.</p>
  <p>By signing in you accept the rules for the use of our systems. Never share your password with anybody. Our staff will not ask you for it by telephone, by letter or in a message, and you should report anybody who does so to the service desk at once.</p>`,
  "Sign in to your account",
);

describe("a page behind a fact", () => {
  it.each([["a bot check", CHECK], ["a login page", LOGIN]])("%s served as if it were the page is no lost quote", async (_, wall) => {
    const w = new World({ [`${F}/p`]: { lines: welcome } });
    await run(w, [fact()], []);
    w.day = WEEKS[1]!;
    w.held[`${F}/p`] = wall;
    const walled = await run(w, [fact()], []);
    expect(found(walled)).toEqual([]);
    expect(walled.factPages[0]!.failed).toMatchObject({ why: "blocked", inARow: 1 });
    w.day = WEEKS[2]!;
    w.held[`${F}/p`] = { lines: ["Eligibility"] };
    expect(found(await run(w, [fact()], []))).toMatchObject([{ why: "no longer on", since: WEEKS[2] }]);
  });

  it("a page of ours that speaks of signing in is still read", async () => {
    const w = new World({ [`${F}/p`]: { lines: ["Please sign in to continue your application.", ...welcome] } });
    expect((await run(w, [fact()], [])).factPages[0]!.failed).toBeUndefined();
  });

  it("two dead pages don't keep us from the site on the same host", async () => {
    const dead = fact({ says: [1, 2].map((n) => ({ quote: "Malaysian citizen", lang: "en", url: `${A}/dead/${n}`, source: "Example" })) });
    const w = new World({ [`${A}/dead/1`]: { down: true }, [`${A}/dead/2`]: { down: true }, [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: welcome } });
    const first = await run(w, [dead], [site()]);
    expect(first.sites[0]).toMatchObject({ first: true, read: 1 });
    expect(first.sites[0]!.failed).toBeUndefined();
  });

  it("a host that moved as a whole, robots.txt and all, is said to have moved", async () => {
    const to = "https://new.example.net";
    const w = new World({ [`${F}/p`]: { to: `${to}/p` }, [`${F}/robots.txt`]: { to: `${to}/robots.txt` } });
    expect((await run(w, [fact()], [])).factPages[0]!.failed).toMatchObject({ why: "moved", to: expect.stringContaining(to) });
  });

  it("a page that has moved, and one silent for three weeks, are news once", async () => {
    const w = new World({ [`${F}/p`]: { lines: welcome } });
    const weekly = async (n: number) => {
      w.day = WEEKS[n]!;
      return lookReport(await run(w, [fact()], [])).changed;
    };
    expect(await weekly(0)).toBe(false);
    w.held[`${F}/p`] = { down: true };
    expect([await weekly(1), await weekly(2), await weekly(3), await weekly(4)]).toEqual([false, false, true, false]);
    w.held[`${F}/p`] = { to: "https://new.example.net/p" };
    expect(await weekly(5)).toBe(true);
    w.day = "2027-03-15";
    expect(lookReport(await run(w, [fact()], [])).changed).toBe(false);
  });

  it("a countdown isn't a new closing every week", async () => {
    let left = 41;
    const w = new World({ [`${F}/p`]: { lines: () => [`Applications are closed. They closed ${left} days ago at 17:0${left % 7}.`, `Applications closed ${left} days ago.`, ...welcome], noTag: true } });
    expect(found(await run(w, [fact()], [])).length).toBeGreaterThan(0);
    w.day = WEEKS[1]!;
    left += 7;
    expect(found(await run(w, [fact()], [])).map((f) => f.since)).not.toContain(WEEKS[1]);
  });

  it("a day that doesn't exist ends nothing", async () => {
    const w = new World({ [`${F}/p`]: { lines: ["Apply by 31 February 2028.", "Applications close on 2028-02-31.", "The deadline is February 30, 2028.", ...welcome] } });
    await expect(run(w, [fact()], [])).resolves.toBeDefined();
  });

  it("a slow host with many facts leaves time for the sites", async () => {
    const says = Array.from({ length: 40 }, (_, n) => ({ quote: "Malaysian citizen", lang: "en", url: `${F}/p${n}`, source: "Example" }));
    const w = new World({ [`${F}/robots.txt`]: { raw: "User-agent: *\nCrawl-delay: 30" }, [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: welcome } });
    for (const { url } of says) w.held[url] = { lines: welcome };
    const seen = await run(w, [fact({ says })], [site()], { minutes: 10 });
    expect(seen.sites[0]).toMatchObject({ first: true, cut: false, read: 1 });
    expect(seen.factPagesLeft).toBeGreaterThan(0);
  });

  it("half a megabyte without a full stop is read in a moment", { timeout: 20_000 }, async () => {
    const w = new World({ [`${F}/a`]: page("Applications are closed ".repeat(20_000)), [`${F}/b`]: page("Malaysian citizen closed not eligible 1 ".repeat(12_000)), [`${F}/c`]: page("(".repeat(500_000)) });
    const says = ["a", "b", "c"].map((p) => ({ quote: "Malaysian citizen", lang: "en", url: `${F}/${p}`, source: "Example" }));
    const began = Date.now();
    await run(w, [fact({ says })], []);
    expect(Date.now() - began).toBeLessThan(5000); // 20 seconds before lines were cut in pieces
  });
});

describe("a site, week after week", () => {
  const two = (w: World, s = site()) => async (n: number) => {
    w.day = WEEKS[n]!;
    return run(w, [], [s]);
  };

  it.each([["a bot check", CHECK], ["a login page", LOGIN], ["a robots.txt that forbids it", undefined]])("a new page behind %s is told when it can be read", async (_, wall) => {
    const w = new World({ [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: ["Nothing yet"] } });
    const look = two(w);
    await look(0);
    w.held[map] = sitemap(["/scholarships"], ["/scholarships/new"]);
    w.held[`${A}/scholarships/new`] = wall ?? { lines: welcome };
    if (!wall) w.held[`${A}/robots.txt`] = { raw: "User-agent: *\nDisallow: /scholarships/new" };
    expect(news(await look(1))).toEqual([]);
    w.held[`${A}/scholarships/new`] = { lines: welcome };
    w.held[`${A}/robots.txt`] = { raw: "" };
    expect(news(await look(2))).toEqual([`${A}/scholarships/new`]);
  });

  it("a page with a counter and today's day in the sitemap is told once", async () => {
    let visits = 100;
    const w = new World({ [`${A}/scholarships`]: { lines: () => [...welcome, `You are visitor ${visits++}`], noTag: true }, [`${A}/scholarships/old`]: { lines: ["Nothing"] } });
    const look = two(w);
    const told: string[][] = [];
    for (const n of [0, 1, 2, 3]) {
      w.held[map] = sitemap(["/scholarships", WEEKS[n]!], ["/scholarships/old", "2020-01-01"], ["/scholarships/older", "2019-01-01"]);
      told.push(news(await look(n)));
    }
    expect(told.flat().length).toBeLessThanOrEqual(1);
  });

  it("days that all move every week don't bury a new page", async () => {
    const w = new World({});
    const look = two(w);
    const pages = Array.from({ length: 90 }, (_, n) => `/scholarships/eligibility/${n}`);
    for (const p of pages) w.held[`${A}${p}`] = { lines: ["Nothing here"] };
    // Three different days of the week just gone, so that no single one is most of the file's.
    const days = (n: number, extra: [string, string?][] = []) => sitemap(...pages.map((p, i): [string, string] => [p, `2027-02-${String(1 + 7 * n - (i % 3)).padStart(2, "0").replace(/^(?:00|-1)$/, "01")}`]), ...extra);
    w.held[map] = days(0);
    await look(0);
    w.held[map] = days(1);
    await look(1);
    w.held[map] = days(2, [["/apply", "2027-02-14"]]);
    w.held[`${A}/apply`] = { lines: welcome };
    expect(news(await look(2))).toEqual([`${A}/apply`]);
  });

  it("old pages behind the links of a new page are not new", async () => {
    const w = new World({ [`${A}/`]: { links: ["/scholarships/a"] }, [`${A}/scholarships/a`]: { lines: ["Nothing"] } });
    const look = two(w);
    await look(0);
    w.held[`${A}/`] = { links: ["/scholarships/a", "/scholarships/new"] };
    w.held[`${A}/scholarships/new`] = { lines: welcome, links: ["/scholarships/old/1", "/scholarships/old/2"] };
    for (const n of [1, 2]) w.held[`${A}/scholarships/old/${n}`] = { lines: ["Open to Malaysian citizens", ...welcome] };
    expect(news(await look(1))).toEqual([`${A}/scholarships/new`]);
    expect(news(await look(2))).toEqual([]);
  });

  it("a slow site known by its links only calls no old page new", async () => {
    const w = new World({ [`${A}/robots.txt`]: { raw: "User-agent: *\nCrawl-delay: 30" }, [`${A}/`]: { links: Array.from({ length: 12 }, (_, n) => `/scholarships/${n}`) } });
    for (let n = 0; n < 12; n++) {
      w.held[`${A}/scholarships/${n}`] = { lines: [`Part ${n}`], links: [`/scholarships/${n}/deep`] };
      w.held[`${A}/scholarships/${n}/deep`] = { lines: [`Deep ${n}`, ...welcome] };
    }
    const look = two(w);
    expect((await look(0)).sites[0]!.read).toBeLessThan(8);
    for (const n of [1, 2, 3]) expect(news(await look(n))).toEqual([]);
  });

  it("the first page for us in a sitemap that had none is news", async () => {
    const w = new World({ [`${A}/`]: { links: ["/scholarships"] }, [`${A}/scholarships`]: { lines: ["Nothing"] }, [map]: sitemap(["/about"], ["/history"]) });
    const look = two(w);
    await look(0);
    w.held[map] = sitemap(["/about"], ["/history"], ["/scholarships/new"]);
    w.held[`${A}/scholarships/new`] = { lines: welcome };
    expect(news(await look(1))).toEqual([`${A}/scholarships/new`]);
  });

  it("a site rebuilt under new addresses is learned again, and said so", async () => {
    const all = (prefix: string) => Array.from({ length: 80 }, (_, n) => `${prefix}/scholarships/${n}`);
    const w = new World({});
    for (const p of [...all("/old"), ...all("/en")]) w.held[`${A}${p}`] = { lines: [`Part ${p}`, ...welcome] };
    const look = two(w);
    w.held[map] = sitemap(...all("/old").map((p): [string] => [p]));
    await look(0);
    w.held[map] = sitemap(...all("/en").map((p): [string] => [p]));
    const rebuilt = await look(1);
    expect(news(rebuilt)).toEqual([]);
    expect(rebuilt.sites[0]).toMatchObject({ first: true, waiting: 0 });
    w.held[map] = sitemap(...[...all("/en"), "/en/scholarships/new"].map((p): [string] => [p]));
    w.held[`${A}/en/scholarships/new`] = { lines: welcome };
    expect(news(await look(2))).toEqual([`${A}/en/scholarships/new`]);
  });

  it("a new word in our own list doesn't make old pages new", async () => {
    const w = new World({ [map]: sitemap(["/scholarships"], ["/merdeka"]), [`${A}/scholarships`]: { lines: ["Nothing"] }, [`${A}/merdeka`]: { lines: ["The Merdeka award"] } });
    await two(w)(0);
    expect(news(await two(w, site({ words: ["Merdeka"] }))(1))).toEqual([]);
  });

  it("old pages in a sitemap file we hadn't opened before are not new", async () => {
    const part = (n: number) => `/part-${n}.xml`;
    const index = (order: number[]) => ({ raw: `<sitemapindex>${order.map((n, i) => `<sitemap><loc>${A}${part(n)}</loc><lastmod>2026-${String(12 - Math.floor(i / 2)).padStart(2, "0")}-1${i % 2}</lastmod></sitemap>`).join("")}</sitemapindex>` });
    const w = new World({});
    const order = Array.from({ length: 14 }, (_, n) => n);
    for (const n of order) {
      w.held[`${A}${part(n)}`] = sitemap([`/scholarships/${n}`], [`/scholarships/${n}/more`]);
      for (const p of [`/scholarships/${n}`, `/scholarships/${n}/more`]) w.held[`${A}${p}`] = { lines: [p, ...welcome] };
    }
    w.held[map] = index(order);
    const look = two(w);
    await look(0);
    w.held[map] = index([...order].reverse());
    expect(news(await look(1))).toEqual([]);
  });

  it("the pages of a sister host that was down at the first look are not new", async () => {
    const B = "https://b.example.org";
    const both = site({ start: [`${A}/`, `${B}/`] });
    const w = new World({ [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: ["Nothing"] }, [`${B}/robots.txt`]: { down: true } });
    w.held[`${B}/sitemap.xml`] = { raw: `<urlset>${[1, 2, 3].map((n) => `<url><loc>${B}/scholarships/${n}</loc></url>`).join("")}</urlset>` };
    for (const n of [1, 2, 3]) w.held[`${B}/scholarships/${n}`] = { lines: [`Part ${n}`, ...welcome] };
    const look = two(w, both);
    await look(0);
    w.held[`${B}/robots.txt`] = { raw: "" };
    expect(news(await look(1))).toEqual([]);
  });

  it("a site that shrank still tells its new pages", async () => {
    const many = Array.from({ length: 2300 }, (_, n): [string] => [`/scholarships/eligibility/${n}`]);
    const w = new World({ [map]: sitemap(...many) });
    for (let n = 0; n < 2300; n++) w.held[`${A}/scholarships/eligibility/${n}`] = { lines: ["Nothing"] };
    const look = two(w);
    await look(0);
    w.held[map] = sitemap(...many.slice(0, 30));
    await look(1);
    w.held[map] = sitemap(...many.slice(0, 30), ["/apply"]);
    w.held[`${A}/apply`] = { lines: welcome };
    expect(news(await look(2))).toEqual([`${A}/apply`]);
  });

  it("one new page among ten thousand is found", async () => {
    const many = Array.from({ length: 10_000 }, (_, n): [string] => [n % 40 === 0 ? `/scholarships/${n}` : `/item/${n}`]);
    const w = new World({ [map]: sitemap(...many) });
    const look = two(w);
    await look(0);
    w.held[map] = sitemap(...many, ["/scholarships/new"]);
    w.held[`${A}/scholarships/new`] = { lines: welcome };
    expect(news(await look(1))).toEqual([`${A}/scholarships/new`]);
  });

  it("a page under two addresses is told once", async () => {
    const w = new World({ [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: ["Nothing"] } });
    const look = two(w);
    await look(0);
    w.held[map] = sitemap(["/scholarships"], ["/scholarships/new"], ["/en/scholarships/new?from=home"]);
    for (const p of ["/scholarships/new", "/en/scholarships/new?from=home"]) w.held[`${A}${p}`] = { lines: welcome };
    expect(news(await look(1))).toHaveLength(1);
  });

  it("a sitemap that is a web page for a week is out of reach, not gone", async () => {
    const w = new World({ [`${A}/`]: { links: ["/scholarships"] }, [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: ["Nothing"] } });
    const look = two(w);
    await look(0);
    w.held[map] = page("We are working on our site. Please come back later.");
    expect((await look(1)).sites[0]!.failed).toBeDefined();
    w.held[map] = sitemap(["/scholarships"], ["/scholarships/new"]);
    w.held[`${A}/scholarships/new`] = { lines: welcome };
    expect(news(await look(2))).toEqual([`${A}/scholarships/new`]);
  });

  it("a sitemap closed to us for good doesn't end our looks at the site", async () => {
    const w = new World({ [`${A}/`]: { links: ["/scholarships"] }, [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: ["Nothing"] } });
    const look = two(w);
    await look(0);
    w.held[map] = { status: 403 };
    for (const n of [1, 2, 3, 4]) await look(n);
    w.held[`${A}/`] = { links: ["/scholarships", "/scholarships/new"] };
    w.held[`${A}/scholarships/new`] = { lines: welcome };
    expect(news(await look(5))).toEqual([`${A}/scholarships/new`]);
  });

  it("four weeks down and back: what came meanwhile is told, and nothing else", async () => {
    const w = new World({ [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: ["Nothing"] } });
    const look = two(w);
    await look(0);
    w.held[`${A}/robots.txt`] = { down: true };
    for (const n of [1, 2, 3, 4]) expect((await look(n)).sites[0]!.failed).toMatchObject({ why: "silent", inARow: n });
    w.held[`${A}/robots.txt`] = { raw: "" };
    w.held[map] = sitemap(["/scholarships"], ["/scholarships/new", "2027-02-10"]);
    w.held[`${A}/scholarships/new`] = { lines: welcome };
    expect(news(await look(5))).toEqual([`${A}/scholarships/new`]);
  });

  it("a new page for a browser, and a new PDF without a reader, are named for a person, once", async () => {
    const w = new World({ [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: ["Nothing"] } });
    const look = two(w);
    await look(0);
    w.held[map] = sitemap(["/scholarships"], ["/scholarships/app"], ["/scholarships/form.pdf"]);
    w.held[`${A}/scholarships/app`] = page(`<div id="root"></div>`);
    const { body, changed } = lookReport(await look(1));
    expect(changed).toBe(true);
    expect(body).toContain(`${A}/scholarships/app`);
    expect(body).toContain(`${A}/scholarships/form.pdf`);
    const later = lookReport(await look(2));
    expect(later.changed).toBe(false);
    expect(later.body).not.toContain("Left for next time");
  });
});

describe("a run that goes wrong", () => {
  it("a stop before the report leaves nothing marked as told", async () => {
    const w = new World({ [`${F}/p`]: { lines: ["Eligibility"] } });
    const said = await run(w, [fact()], [], { stopBeforeReport: true });
    expect(found(said)).toHaveLength(1);
    w.day = WEEKS[1]!;
    expect(lookReport(await run(w, [fact()], []))).toMatchObject({ changed: true, body: expect.stringContaining("1. Facts that may no longer stand") });
  });

  it("one site that trips our own program doesn't end the run", async () => {
    const w = new World({ [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: welcome } });
    const bad = site({ id: "bad" });
    Object.defineProperty(bad, "subject", { get: () => { throw new Error("tripped"); } });
    const loud = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { sites } = await run(w, [], [site(), bad]);
    expect(loud).toHaveBeenCalledOnce();
    loud.mockRestore();
    expect(sites.map((s) => [s.id, s.failed?.why])).toEqual([["a", undefined], ["bad", "stumbled"]]);
  });

  it("a memory file cut in half starts afresh, says so, and hurts no other", async () => {
    const w = new World({ [`${F}/p`]: { lines: welcome }, [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: ["Nothing"] } });
    await run(w, [fact()], [site()]);
    const file = memoryFile("sites/a.json");
    truncateSync(file, Math.floor(statSync(file).size / 2));
    w.day = WEEKS[1]!;
    const again = await run(w, [fact()], [site()]);
    expect(again.broken).toEqual(["sites/a.json"]);
    expect(again.sites[0]).toMatchObject({ first: true });
    expect(memoryOf().looked).toBe(WEEKS[1]);
    expect(found(again)).toEqual([]);
  });
});

describe("the report against hostile words", () => {
  it("a title and a sentence without end leave room for everything else", async () => {
    const long = "Applications are closed ".repeat(8000).trim();
    const w = new World({ [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: ["Nothing"] }, [`${F}/p`]: { lines: [long, ...welcome] }, [`${F}/q`]: { status: 403 } });
    const facts = [fact(), fact({ slug: "other", says: [{ quote: "Malaysian citizen", lang: "en", url: `${F}/q`, source: "Example" }] })];
    await run(w, [], [site()]);
    w.day = WEEKS[1]!;
    w.held[map] = sitemap(["/scholarships"], ["/scholarships/new"]);
    w.held[`${A}/scholarships/new`] = page(`<p>${welcome.join("</p><p>")}</p><p>${filler}</p>`, "`` ```\n# Big @everyone [x](https://evil.example) <!-- ".repeat(2000));
    const { body } = lookReport(await run(w, facts, [site()]));
    expect(body.length).toBeLessThan(8000);
    expect(body).toContain("5. What we couldn't read");
    expect(body).toContain(`${F}/q`);
    // Outside code spans there is only our own text.
    const ours = body.replace(/(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g, "");
    expect(ours).not.toMatch(/@everyone|evil|<!--|# Big/);
  });
});
