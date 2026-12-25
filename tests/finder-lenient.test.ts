import { createServer, type Server } from "node:net";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isBadHeader, lenientFetch, viaNode } from "../pipeline/finder/lenient";

// A real server on this computer, because the point is what Node's own parser does with a bad header.
let server: Server;
let base = "";
const seen: string[] = [];
beforeAll(async () => {
  server = createServer((socket) => {
    socket.on("error", () => undefined);
    socket.once("data", (data) => {
      const text = data.toString("latin1");
      seen.push(text);
      const body = "User-agent: *\nDisallow: /secret\n";
      const moved = text.startsWith("GET /moved");
      const head = moved ? "HTTP/1.1 302 Found\r\nLocation: /robots.txt" : "HTTP/1.1 200 OK\r\nContent-Type: text/plain";
      socket.end(`${head}\r\nX-Bad: a\x01b\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n${body}`, "latin1");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe("a server with a malformed header", () => {
  it("is what plain fetch refuses", async () => {
    const error = await fetch(`${base}/robots.txt`).then(() => undefined, (e: unknown) => e);
    expect(isBadHeader(error)).toBe(true);
  });
  it("is read the lenient way, with the bot's own name and without the bad header", async () => {
    const res = await viaNode(`${base}/robots.txt`, { headers: { "User-Agent": "NAMSA-Test/1.0" } });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Disallow: /secret");
    expect(res.headers.get("x-bad")).toBeNull();
    expect(seen.at(-1)).toMatch(/user-agent: NAMSA-Test\/1\.0/i);
  });
  it("still doesn't follow a redirect by itself", async () => {
    const res = await viaNode(`${base}/moved`);
    expect([res.status, res.headers.get("location")]).toEqual([302, "/robots.txt"]);
  });
});

describe("lenientFetch", () => {
  const bad = Object.assign(new TypeError("fetch failed"), { cause: new Error("Response does not match the HTTP/1.1 protocol (Invalid header value char)") });
  it("waits a second before its second try, then goes straight to the lenient way for that host", async () => {
    const calls: string[] = [];
    const f = lenientFetch(
      (async (u: string) => {
        calls.push(`plain ${u}`);
        throw bad;
      }) as unknown as typeof fetch,
      async (u) => {
        calls.push(`lenient ${u}`);
        return new Response("ok");
      },
      async (ms) => {
        calls.push(`wait ${ms}`);
      },
    );
    await f("https://a.example.org/1");
    await f("https://a.example.org/2");
    expect(calls).toEqual(["plain https://a.example.org/1", "wait 1000", "lenient https://a.example.org/1", "lenient https://a.example.org/2"]);
  });
  it("gives up on every other error, a bad certificate above all", async () => {
    const other = Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error("unable to verify the first certificate"), { code: "UNABLE_TO_VERIFY_LEAF_SIGNATURE" }) });
    const f = lenientFetch((async () => {
      throw other;
    }) as unknown as typeof fetch, async () => new Response("never"));
    await expect(f("https://a.example.org/")).rejects.toBe(other);
  });
  it("leaves a refusal alone", async () => {
    const f = lenientFetch((async () => new Response("", { status: 403 })) as unknown as typeof fetch, async () => new Response("never"));
    expect((await f("https://a.example.org/")).status).toBe(403);
  });
});
