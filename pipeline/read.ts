// Reads many pages politely (HANDOFF §7.2): plain requests first, then a headless browser, one page at a
// time, for the few that are JavaScript shells. Each page's robots.txt is checked before either.
import type { FetchResult } from "./fetch";
import { normalise } from "./normalise";

export interface Reader {
  page(url: string): Promise<FetchResult>;
  allowed(url: string): Promise<boolean>;
  /** Loads a page in a real browser. Left out in tests and fixture runs. */
  browser?: (url: string) => Promise<FetchResult>;
  sleep?: (ms: number) => Promise<void>;
}
export interface PageRequest {
  key: string;
  url: string;
  /** How it was read last time. */
  prefer: "fetch" | "browser";
}
export interface PageRead {
  result: FetchResult;
  jsShell: boolean;
}

const BROWSER_GAP_MS = 1000;
const isShell = (r: FetchResult) => r.outcome === "ok" && normalise(r.body ?? "").jsShell;

export async function readPages(requests: PageRequest[], reader: Reader): Promise<Map<string, PageRead>> {
  const out = new Map<string, PageRead>();
  const shells: PageRequest[] = [];
  await Promise.all(
    requests.map(async (q) => {
      if (q.prefer === "browser" && reader.browser) {
        shells.push(q);
        return;
      }
      const result = await reader.page(q.url);
      const jsShell = isShell(result);
      out.set(q.key, { result: jsShell ? { ...result, fetcher: "browser" } : result, jsShell });
      if (jsShell && reader.browser) shells.push(q);
    }),
  );
  const sleep = reader.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  for (const q of shells) {
    await sleep(BROWSER_GAP_MS);
    const url = out.get(q.key)?.result.finalUrl ?? q.url;
    if (!(await reader.allowed(url))) {
      out.set(q.key, { result: { url: q.url, outcome: "robots", fetcher: "browser" }, jsShell: false });
      continue;
    }
    await sleep(BROWSER_GAP_MS); // robots.txt may have been read a moment ago, from the same site
    let result = { ...(await reader.browser!(url)), url: q.url };
    // A page that sent the browser somewhere robots.txt closes off is not read.
    if (result.finalUrl !== undefined && result.finalUrl !== url && !(await reader.allowed(result.finalUrl))) result = { url: q.url, outcome: "robots", fetcher: "browser" };
    // A browser that isn't installed leaves the page as what it is: a shell nobody has read yet.
    const failed = result.outcome === "network" && out.has(q.key);
    if (!failed) out.set(q.key, { result, jsShell: isShell(result) });
  }
  return out;
}
