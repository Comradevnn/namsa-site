import { describe, expect, it } from "vitest";
import { browserPage } from "../pipeline/browserFetch";
import { createFetcher, type FetcherOptions } from "../pipeline/fetch";

type Route = (init: RequestInit) => Response | Promise<Response>;
const html = (body = "<p>ok</p>", type = "text/html; charset=utf-8", status = 200) => () => new Response(body, { status, headers: { "content-type": type } });
const status = (code: number) => () => new Response("", { status: code });
const redirect = (to: string) => () => new Response(null, { status: 302, headers: { location: to } });
const hang: Route = () => new Promise<Response>(() => undefined);

/** A fake web with a fake clock. Unlisted robots.txt files are 404; a list answers one call at a time. */
function web(routes: Record<string, Route | Route[]>, options: Partial<FetcherOptions> = {}) {
  let clock = 0;
  const calls: { url: string; at: number; init: RequestInit }[] = [];
  const fetchImpl = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, at: clock, init });
    const route = routes[url];
    const handler = Array.isArray(route) ? (route.length > 1 ? route.shift() : route[0]) : route;
    if (handler) return handler(init);
    if (url.endsWith("/robots.txt")) return new Response("", { status: 404 });
    throw new TypeError("no such host");
  }) as typeof fetch;
  const fetcher = createFetcher({
    userAgent: "NAMSA-ResourceHub-Bot/1.0 (+https://example.org/bot)",
    fetchImpl,
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
    ...options,
  });
  return { fetcher, calls, urls: () => calls.map((c) => c.url) };
}
const A = "https://a.example.org";

describe("politeness", () => {
  it("identifies itself and keeps starts on one host a second apart, robots.txt included", async () => {
    const { fetcher, calls } = web({ [`${A}/1`]: html(), [`${A}/2`]: html() });
    await Promise.all([fetcher.page(`${A}/1`), fetcher.page(`${A}/2`)]);
    expect(calls.map((c) => c.at)).toEqual([0, 1000, 2000]);
    expect(new Headers(calls[1]!.init.headers).get("user-agent")).toContain("NAMSA-ResourceHub-Bot/1.0");
    expect(calls[1]!.init.redirect).toBe("manual");
  });
  it("honours a longer Crawl-delay, up to 30 s", async () => {
    for (const [delay, gap] of [[5, 5000], [600, 30_000]]) {
      const { fetcher, calls } = web({ [`${A}/robots.txt`]: html(`User-agent: *\nCrawl-delay: ${delay}`, "text/plain"), [`${A}/1`]: html() });
      await fetcher.page(`${A}/1`);
      expect(calls[1]!.at).toBe(gap);
    }
  });
  it("runs no more than the cap at once", async () => {
    let running = 0;
    let most = 0;
    const slow: Route = async () => {
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      return new Response("x", { headers: { "content-type": "text/html" } });
    };
    const hosts = Array.from({ length: 9 }, (_, i) => `https://h${i}.example.org/p`);
    const { fetcher } = web(Object.fromEntries(hosts.map((u) => [u, slow])), { concurrency: 3 });
    const results = await Promise.all(hosts.map((u) => fetcher.page(u)));
    expect(results.every((r) => r.outcome === "ok")).toBe(true);
    expect(most).toBe(3);
  });
});

describe("robots.txt", () => {
  const rules = html("User-agent: namsa-resourcehub-bot\nDisallow: /private", "text/plain");
  it("is read once per origin and a disallowed URL is never requested", async () => {
    const { fetcher, urls } = web({ [`${A}/robots.txt`]: rules, [`${A}/open`]: html() });
    expect((await fetcher.page(`${A}/private/x`)).outcome).toBe("robots");
    expect((await fetcher.page(`${A}/open`)).outcome).toBe("ok");
    expect(await fetcher.allowed(`${A}/private`)).toBe(false);
    expect(urls()).toEqual([`${A}/robots.txt`, `${A}/open`]);
  });
  it.each([
    [404, true],
    [410, true],
    [400, true],
    [401, false],
    [403, false],
    [429, false],
    [503, false],
  ])("status %i means allowed: %s", async (code, allowed) => {
    const { fetcher } = web({ [`${A}/robots.txt`]: status(code) });
    expect(await fetcher.allowed(`${A}/p`)).toBe(allowed);
  });
  it("stays away when robots.txt is unreachable or times out", async () => {
    const down: Route = () => Promise.reject(new TypeError("down"));
    for (const route of [down, hang]) {
      const { fetcher, urls } = web({ [`${A}/robots.txt`]: route, [`${A}/p`]: html() }, { timeoutMs: 10 });
      expect((await fetcher.page(`${A}/p`)).outcome).toBe("robots");
      expect(urls()).not.toContain(`${A}/p`);
    }
  });
});

describe("redirects", () => {
  const B = "https://b.example.org";
  it("checks the other origin's robots.txt before following", async () => {
    const { fetcher, urls } = web({ [`${A}/p`]: redirect(`${B}/q`), [`${B}/robots.txt`]: html("User-agent: *\nDisallow: /", "text/plain"), [`${B}/q`]: html() });
    expect(await fetcher.page(`${A}/p`)).toMatchObject({ outcome: "robots", finalUrl: `${B}/q` });
    expect(urls()).not.toContain(`${B}/q`);
  });
  it("records the final URL, stops after five hops and refuses unsafe targets", async () => {
    const ok = web({ [`${A}/p`]: redirect("/q"), [`${A}/q`]: html("<p>there</p>") });
    expect(await ok.fetcher.page(`${A}/p`)).toMatchObject({ outcome: "ok", finalUrl: `${A}/q`, body: "<p>there</p>" });
    const loop = web({ [`${A}/p`]: redirect("/p") });
    expect((await loop.fetcher.page(`${A}/p`)).outcome).toBe("http_error");
    expect(loop.urls().filter((u) => u === `${A}/p`)).toHaveLength(6);
    for (const target of ["http://127.0.0.1/x", "file:///etc/passwd"]) {
      const bad = web({ [`${A}/p`]: redirect(target) });
      expect((await bad.fetcher.page(`${A}/p`)).outcome).toBe("network");
      expect(bad.urls()).toHaveLength(2);
    }
  });
});

describe("failures", () => {
  const run = async (routes: Route[], options: Partial<FetcherOptions> = {}) => {
    const { fetcher, urls } = web({ [`${A}/p`]: routes }, options);
    const result = await fetcher.page(`${A}/p`);
    return { ...result, tries: urls().filter((u) => u === `${A}/p`).length };
  };
  it("retries once after a 5xx or a timeout, never after a 4xx", async () => {
    expect(await run([status(500), html()])).toMatchObject({ outcome: "ok", tries: 2 });
    expect(await run([status(502)])).toMatchObject({ outcome: "http_error", httpStatus: 502, tries: 2 });
    expect(await run([hang], { timeoutMs: 10 })).toMatchObject({ outcome: "timeout", tries: 2 });
    expect(await run([status(404)])).toMatchObject({ outcome: "http_error", tries: 1 });
    expect(await run([status(403)])).toMatchObject({ outcome: "blocked", tries: 1 });
    expect(await run([status(429)])).toMatchObject({ outcome: "blocked", tries: 1 });
  });
  it("times out a body that stalls", async () => {
    const stalled = () => new Response(new ReadableStream({ start() {} }), { headers: { "content-type": "text/html" } });
    expect(await run([stalled], { timeoutMs: 10 })).toMatchObject({ outcome: "timeout" });
  });
  it("caps the body and turns away other content types", async () => {
    expect(await run([html("x".repeat(50))], { maxBytes: 10 })).toMatchObject({ outcome: "too_large" });
    expect(await run([html("%PDF", "application/pdf")])).toMatchObject({ outcome: "not_html" });
  });
  it("decodes by the charset header", async () => {
    const latin1 = () => new Response(new Uint8Array([0x63, 0x61, 0x66, 0xe9]), { headers: { "content-type": "text/html; charset=iso-8859-1" } });
    expect((await run([latin1])).body).toBe("café");
  });
  it("never requests an address, localhost or a bare name", async () => {
    const { fetcher, calls } = web({});
    for (const url of ["http://127.0.0.1/", "http://2130706433/", "http://[::1]/", "http://localhost/", "http://localhost./", "http://intranet/", "ftp://a.example.org/", "nonsense"]) {
      expect((await fetcher.page(url)).outcome, url).toBe("network");
      expect(await fetcher.allowed(url)).toBe(false);
    }
    expect(calls).toHaveLength(0);
    expect((await browserPage("http://localhost/", { userAgent: "x" })).outcome).toBe("network");
  });
  it("reads JSON, and reports broken JSON as an outcome", async () => {
    const { fetcher } = web({ [`${A}/ok`]: html('{"a":1}', "application/json"), [`${A}/bad`]: html("<html>", "application/json") });
    expect(await fetcher.json(`${A}/ok`)).toEqual({ outcome: "ok", httpStatus: 200, data: { a: 1 } });
    expect(await fetcher.json(`${A}/bad`)).toEqual({ outcome: "http_error", httpStatus: 200 });
  });
});
