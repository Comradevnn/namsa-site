// More attacks on the weekly look, aimed at the repairs of the first thirty-three by a reader who had not made them. Every case
// runs for some weeks and says what a sensible person would expect of the report. Told or named "by hand": both do.
import { describe, expect, it } from "vitest";
import { lookReport } from "../pipeline/finder/look-report";
import { A, F, fact, filler, run, site, sitemap, welcome, World, type Held } from "./look-world";

type Result = Awaited<ReturnType<typeof run>>;
const map = `${A}/sitemap.xml`;
const week = (n: number) => new Date(Date.UTC(2027, 1, 1 + 7 * n)).toISOString().slice(0, 10);
const inWords = (day: string) => new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const page = (body: string, title = "Example"): Held => ({ raw: `<title>${title}</title><main>${body}</main>`, type: "text/html" });
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const news = (r: Result) => r.looks.map((l) => l.page.url);
/** Every address the report puts before a person: told, or to open by hand. */
const named = (r: Result) => [...news(r), ...r.byHand.map((p) => p.url)];
const found = (r: Result) => r.factPages.flatMap((p) => p.findings);
const looking = (w: World, id = "a") => async (n: number) => {
  w.day = week(n);
  return run(w, [], [site({ id })]);
};
const index = (files: string[]): Held => ({ raw: `<sitemapindex>${files.map((f) => `<sitemap><loc>${A}/${f}.xml</loc></sitemap>`).join("")}</sitemapindex>` });

describe("a quiet site with a sitemap", () => {
  it("the week's only new page, closed to us, is named after two looks, and the site isn't said to be shut", async () => {
    const w = new World({ [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: ["Nothing"] } });
    const look = looking(w);
    await look(0);
    w.held[map] = sitemap(["/scholarships"], ["/scholarships/new"]);
    w.held[`${A}/scholarships/new`] = { status: 403 };
    const weeks = [await look(1), await look(2), await look(3), await look(4)];
    expect(weeks.flatMap(named)).toEqual([`${A}/scholarships/new`]);
    expect(weeks.map((r) => r.sites[0]!.failed)).toEqual([undefined, undefined, undefined, undefined]);
  });

  it("a page we know, changed while it gave an error for two weeks, is told or named in the end", async () => {
    const w = new World({ [`${A}/scholarships`]: { lines: ["Nothing yet"] } });
    const look = looking(w);
    const listed = (day: string, more: number) => sitemap(["/scholarships", day], ["/scholarships/other", "2020-01-01"], ...range(more).map((n): [string] => [`/scholarships/n${n}`]));
    w.held[map] = listed("2026-01-01", 0);
    await look(0);
    const seen = new Set<string>();
    for (const n of [1, 2, 3, 4]) {
      w.held[`${A}/scholarships/n${n - 1}`] = { lines: [`Part ${n}`] }; // something new answers every week: the site is fine
      w.held[map] = listed("2027-02-03", n);
      w.held[`${A}/scholarships`] = n < 3 ? { status: 503 } : { lines: welcome };
      for (const url of named(await look(n))) seen.add(url);
    }
    expect([...seen]).toEqual([`${A}/scholarships`]);
  });

  it("a page dated a little before the last look is found, though the sitemap showed it only after", async () => {
    const old: [string, string][] = [["/scholarships", "2026-05-01"], ["/scholarships/other", "2020-01-01"]];
    // The site makes its sitemap once a day: what changed the evening before our look stands in it the day after.
    const late = new World({ [`${A}/scholarships`]: { lines: ["Nothing yet"] }, [map]: sitemap(...old) });
    const lateLook = looking(late, "late");
    for (const n of [0, 1]) await lateLook(n);
    late.held[`${A}/scholarships`] = { lines: welcome };
    late.held[map] = sitemap(["/scholarships", "2027-02-07"], old[1]!);
    const changed = [...news(await lateLook(2)), ...news(await lateLook(3))];
    // Written in January and put online now, in a file we read every week; another file of the site is always empty.
    const part = new World({ [map]: index(["a", "b"]), [`${A}/a.xml`]: sitemap(...old), [`${A}/b.xml`]: { raw: "<urlset></urlset>" }, [`${A}/scholarships`]: { lines: ["Nothing"] } });
    const partLook = looking(part, "part");
    for (const n of [0, 1]) await partLook(n);
    part.held[`${A}/a.xml`] = sitemap(...old, ["/scholarships/new", "2027-01-20"]);
    part.held[`${A}/scholarships/new`] = { lines: welcome };
    const added = [...news(await partLook(2)), ...news(await partLook(3))];
    expect({ changed, added }).toEqual({ changed: [`${A}/scholarships`], added: [`${A}/scholarships/new`] });
  });

  it("a new page in the twelfth of fourteen sitemap files is found in the end", async () => {
    const w = new World({ [map]: index(range(14).map((n) => `part-${n}`)) });
    for (const n of range(14)) {
      w.held[`${A}/part-${n}.xml`] = sitemap([`/scholarships/${n}`]);
      w.held[`${A}/scholarships/${n}`] = { lines: ["Nothing"] };
    }
    const look = looking(w);
    for (const n of [0, 1, 2]) await look(n);
    w.held[`${A}/part-11.xml`] = sitemap(["/scholarships/11"], ["/scholarships/new"]);
    w.held[`${A}/scholarships/new`] = { lines: welcome };
    const seen: string[] = [];
    for (const n of [3, 4, 5, 6]) seen.push(...news(await look(n)));
    expect(seen).toEqual([`${A}/scholarships/new`]);
  });

  it("a new page that sends us on to another site is named", async () => {
    const w = new World({ [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: ["Nothing"] } });
    const look = looking(w);
    await look(0);
    w.held[map] = sitemap(["/scholarships"], ["/scholarships/apply-2028"]);
    w.held[`${A}/scholarships/apply-2028`] = { to: "https://forms.example.net/award" };
    expect([...named(await look(1)), ...named(await look(2))]).toEqual([`${A}/scholarships/apply-2028`]);
  });
});

describe("a busy site that moves the days of ninety pages every week", () => {
  const paths = range(90).map((n) => `/scholarships/eligibility/${n}`);
  const days = (n: number, ...extra: [string, string?][]) => sitemap(...paths.map((p, i): [string, string] => [p, new Date(Date.UTC(2027, 1, 1 + 7 * n - ((i * 7 + n * 3) % 5))).toISOString().slice(0, 10)]), ...extra);

  it("tells no page twice that never changed", async () => {
    const w = new World({});
    for (const [i, p] of paths.entries()) w.held[A + p] = { lines: ["Eligibility", `Malaysian citizens may apply for award ${i}`, welcome[2]!] };
    const look = looking(w);
    const told: string[] = [];
    for (const n of range(5)) {
      w.held[map] = days(n);
      told.push(...news(await look(n)));
    }
    expect(told.filter((url, i) => told.indexOf(url) !== i)).toEqual([]);
  });

  it("reaches a changed page low on the list, and a new one that had one bad week, within six weeks", async () => {
    const w = new World({ [`${A}/apply`]: { lines: ["Nothing yet"] }, [`${A}/scholarships/new`]: { status: 503 } });
    for (const p of paths) w.held[A + p] = { lines: ["Nothing here"] };
    const look = looking(w);
    w.held[map] = days(0, ["/apply", "2026-01-01"]);
    await look(0);
    w.held[`${A}/apply`] = { lines: ["Who may apply", ...welcome.slice(1)] };
    const seen = new Set<string>();
    for (const n of [1, 2, 3, 4, 5, 6]) {
      w.held[map] = days(n, ["/apply", "2027-02-04"], ["/scholarships/new", "2027-02-05"]);
      for (const url of named(await look(n))) seen.add(url);
      w.held[`${A}/scholarships/new`] = { lines: ["Eligibility", "Malaysian citizens studying at any university overseas"] };
    }
    expect([...seen].sort()).toEqual([`${A}/apply`, `${A}/scholarships/new`]);
  });
});

describe("a site known by its links", () => {
  it("a page we know that names a new closing date is news", async () => {
    const award = (day: string) => ({ lines: [...welcome, `Applications close on ${day}.`] });
    const w = new World({ [`${A}/`]: { links: ["/scholarships/award"] }, [`${A}/scholarships/award`]: award("20 February 2027") });
    const look = looking(w);
    for (const n of [0, 1]) await look(n);
    w.held[`${A}/scholarships/award`] = award("30 June 2027");
    expect([...news(await look(2)), ...news(await look(3))]).toEqual([`${A}/scholarships/award`]);
  });

  it("last year's pages, taken down, don't keep us from the pages still there", async () => {
    const old = range(12).map((n) => `/scholarships/eligibility/apply/${n}`);
    const w = new World({ [`${A}/`]: { links: [...old, "/scholarships/list"] }, [`${A}/scholarships/list`]: { lines: ["All we offer"] } });
    for (const p of old) w.held[A + p] = { lines: [`Award ${p}`] };
    const look = looking(w);
    await look(0);
    for (const p of old) delete w.held[A + p];
    w.held[`${A}/`] = { links: ["/scholarships/list"] };
    for (const n of [1, 2, 3]) await look(n);
    w.held[`${A}/scholarships/list`] = { lines: ["All we offer"], links: ["/scholarships/new"] };
    w.held[`${A}/scholarships/new`] = { lines: welcome };
    expect([...news(await look(4)), ...news(await look(5))]).toEqual([`${A}/scholarships/new`]);
  });

  it("twenty-five new pages on one list are not a rebuilt site while every old page stands unchanged", async () => {
    const parts = range(8).map((n) => `/scholarships/part-${n}`);
    const w = new World({ [`${A}/`]: { links: parts, noTag: true } });
    for (const p of parts) {
      const below = range(10).map((n) => `${p}/${n}`);
      w.held[A + p] = { lines: [p], links: below };
      for (const b of below) w.held[A + b] = { lines: [b] };
    }
    const look = looking(w);
    for (const n of [0, 1]) await look(n);
    const added = range(25).map((n) => `/scholarships/round-2028/${n}`);
    w.held[A + parts[0]!]!.links!.push(...added);
    for (const [n, p] of added.entries()) w.held[A + p] = { lines: ["Eligibility", `Malaysian citizens may apply for award ${n}`, welcome[2]!] };
    const weeks = [await look(2), await look(3), await look(4)];
    expect(weeks.map((r) => r.sites[0]!.again)).toEqual([undefined, undefined, undefined]);
    expect(new Set(weeks.flatMap(news)).size).toBe(25);
  });
});

describe("what counts as news", () => {
  const other: [string, string] = ["/scholarships/other", "2020-01-01"];

  it("a page whose round was closed and is open again is news, though it names no day", async () => {
    const w = new World({ [`${A}/scholarships`]: { lines: [...welcome, "Applications for 2027 are closed."] }, [map]: sitemap(["/scholarships", "2026-05-01"], other) });
    const look = looking(w);
    for (const n of [0, 1]) await look(n);
    w.held[`${A}/scholarships`] = { lines: [...welcome, "Applications for 2028 are now open."] };
    w.held[map] = sitemap(["/scholarships", week(2)], other);
    expect(news(await look(2))).toEqual([`${A}/scholarships`]);
  });

  it("two new awards with the same rule, in the same week, both stand in the report", async () => {
    const w = new World({ [`${A}/scholarships`]: { lines: ["Nothing"] }, [map]: sitemap(["/scholarships"]) });
    const look = looking(w);
    await look(0);
    w.held[map] = sitemap(["/scholarships"], ["/scholarships/law"], ["/scholarships/medicine"]);
    for (const p of ["law", "medicine"]) w.held[`${A}/scholarships/${p}`] = { lines: [`The ${p} award`, ...welcome] };
    const all = [await look(1), await look(2)].map((r) => lookReport(r).body).join("\n");
    expect(["law", "medicine"].filter((p) => !all.includes(`/scholarships/${p}`))).toEqual([]);
  });

  it("today's day on a page, or a counter under twenty-four deadlines, is not news every week", async () => {
    let day = "";
    let visits = 0;
    const pages = {
      today: () => [...welcome, `Status on ${inWords(day)}: open for applications.`],
      deadlines: () => [...welcome, ...range(24).map((n) => `Applications to college ${n + 1} close on ${n + 1} October 2027.`), `Visitor ${visits++}`],
    };
    const told: Record<string, string[]> = {};
    for (const [id, lines] of Object.entries(pages)) {
      const w = new World({ [`${A}/scholarships`]: { lines, noTag: true } });
      for (const n of range(5)) {
        day = week(n);
        w.held[map] = sitemap(["/scholarships", day], other);
        told[id] = [...(told[id] ?? []), ...news(await looking(w, id)(n))];
      }
    }
    expect(told).toEqual({ today: [], deadlines: [] });
  });
});

describe("walls and failures", () => {
  it("a service stopped until further notice is a lost quote, not a wall", async () => {
    const quote = "Malaysians can renew a passport at this office.";
    const passport = fact({ topic: "papers", says: [{ quote, lang: "en", url: `${F}/p`, source: "Example" }] });
    const w = new World({ [`${F}/p`]: { lines: ["Passports", quote] } });
    await run(w, [passport], []);
    w.day = week(1);
    w.held[`${F}/p`] = { lines: ["Passports", "Passport renewal is temporarily unavailable at this office until further notice."] };
    expect(found(await run(w, [passport], []))).toMatchObject([{ why: "no longer on", quote }]);
  });

  it("a front page with a login box above its links is the front page", async () => {
    const front = (...paths: string[]) => page(`<h2>Log masuk</h2><h2>Biasiswa</h2><p>${filler}</p>${paths.map((p) => `<a href="${p}">Biasiswa</a>`).join("")}`);
    const w = new World({ [`${A}/`]: front("/scholarships/a"), [`${A}/scholarships/a`]: { lines: ["Nothing"] } });
    const look = looking(w);
    for (const n of [0, 1]) await look(n);
    w.held[`${A}/`] = front("/scholarships/a", "/scholarships/new");
    w.held[`${A}/scholarships/new`] = { lines: welcome };
    expect(news(await look(2))).toEqual([`${A}/scholarships/new`]);
  });

  it("a page that fails in two ways by turns is not new on the list every second week", async () => {
    const w = new World({ [`${F}/p`]: { lines: welcome } });
    await run(w, [fact()], []);
    const fresh: number[] = [];
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
      w.day = week(n);
      w.held[`${F}/p`] = n % 2 === 1 ? page(`<div id="root"></div>`) : { status: 403 };
      if (lookReport(await run(w, [fact()], [])).changed) fresh.push(n);
    }
    expect(fresh.length).toBeLessThanOrEqual(2);
  });

  it("a site that sends us to its own www, in trouble for a week, has not moved", async () => {
    const w = new World({ [map]: sitemap(["/scholarships"]), [`${A}/scholarships`]: { lines: ["Nothing"] } });
    const look = looking(w);
    await look(0);
    w.held[`${A}/robots.txt`] = { to: "https://www.a.example.org/robots.txt" };
    w.held["https://www.a.example.org/robots.txt"] = { status: 503 };
    const second = await look(1);
    expect(second.sites[0]!.failed).toEqual({ why: "silent", inARow: 1 });
    expect(lookReport(second).changed).toBe(false);
  });

  it("on a slow host with twelve facts, the page that failed once has its turn again", async () => {
    const urls = range(12).map((n) => `${F}/p${n}`);
    const facts = urls.map((url, n) => fact({ slug: `f${n}`, says: [{ quote: "Malaysian citizen", lang: "en", url, source: "Example" }] }));
    const w = new World({ [`${F}/robots.txt`]: { raw: "User-agent: *\nCrawl-delay: 30" } });
    for (const url of urls) w.held[url] = { lines: welcome };
    w.held[urls[0]!] = { status: 503 };
    await run(w, facts, []);
    w.held[urls[0]!] = { lines: ["Eligibility"] };
    const lost: string[] = [];
    for (const n of [1, 2, 3, 4, 5, 6]) {
      w.day = week(n);
      lost.push(...found(await run(w, facts, [])).filter((f) => f.since === w.day).map((f) => f.slug));
    }
    expect(lost).toEqual(["f0"]);
  });
});
