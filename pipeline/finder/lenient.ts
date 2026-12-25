// A few official servers send a header that Node's strict parser refuses, so `fetch` fails before the page arrives.
// For that one error the same request is made again with Node's lenient header parser. Certificates are verified as
// always, and a host that refuses the bot (403) is never asked a second time.
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { Readable } from "node:stream";

const PAUSE_MS = 1000;
/** The only headers the fetcher reads. The others may hold the characters that broke the first try. */
const KEPT = ["content-type", "content-length", "location", "etag", "last-modified", "date"];

/** The error `fetch` gives for a malformed header, and no other. */
export function isBadHeader(error: unknown): boolean {
  const cause = (error as { cause?: { code?: unknown; message?: unknown } } | undefined)?.cause;
  return /^HPE_|does not match the HTTP\/1\.1 protocol/.test(`${String(cause?.code ?? "")}${String(cause?.message ?? "")}`);
}

export function viaNode(address: string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(address);
  return new Promise((resolve, reject) => {
    const send = url.protocol === "http:" ? httpRequest : httpsRequest;
    const req = send(url, { headers: Object.fromEntries(new Headers(init.headers)), insecureHTTPParser: true, signal: init.signal ?? undefined }, (res) => {
      const status = res.statusCode ?? 0;
      const headers = new Headers();
      for (const name of KEPT) {
        const value = res.headers[name];
        if (typeof value === "string" && /^[\x20-\x7e]*$/.test(value)) headers.set(name, value);
      }
      if (status < 200 || status > 599) {
        res.destroy();
        reject(new TypeError("Not a usable answer"));
        return;
      }
      const empty = status === 204 || status === 205 || status === 304;
      if (empty) res.resume();
      resolve(new Response(empty ? null : (Readable.toWeb(res) as ReadableStream<Uint8Array>), { status, headers }));
    });
    req.on("error", reject);
    req.end();
  });
}

/** `fetch`, with the lenient way for hosts that need it. The second try keeps the one request a second. */
export function lenientFetch(first: typeof fetch = fetch, second = viaNode, sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))): typeof fetch {
  const needIt = new Set<string>();
  return async (input, init) => {
    const address = input instanceof Request ? input.url : String(input);
    const { host } = new URL(address);
    if (needIt.has(host)) return second(address, init);
    try {
      return await first(input, init);
    } catch (error) {
      if (!isBadHeader(error)) throw error;
      needIt.add(host);
      await sleep(PAUSE_MS);
      return second(address, init);
    }
  };
}
