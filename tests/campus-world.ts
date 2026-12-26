// A made-up university for the campus finder: what each address holds, and a list of everything asked for.
import { createFetcher, type FetchResult } from "../pipeline/fetch";
import { campusGate, walkCampus, type CampusDeps, type Walk } from "../pipeline/finder/campus-crawl";
import type { Campus } from "../pipeline/finder/campus-list";
import type { Visit } from "../pipeline/finder/campus-crawl";
import type { FinderPage } from "../pipeline/finder/types";

export const TODAY = "2027-02-01";
export const campus: Campus = {
  id: "example",
  name: "Example University",
  domain: "example.edu",
  offices: { international: "https://intl.example.edu/", housing: "https://housing.example.edu/" },
};

export interface Held {
  title?: string;
  lines?: string[];
  links?: Record<string, string>;
  raw?: string;
  status?: number;
  to?: string;
}
let made = 0;
export const page = (title: string, lines: string[] = [], links: Record<string, string> = {}): Held => ({ title, lines: [...lines, `This is page ${++made} of the office's own pages. ${"It tells who works here and when the desk is open. ".repeat(6)}`], links });

export interface WalkOptions extends Partial<Pick<CampusDeps, "out" | "late" | "sleep">> {
  browser?: (url: string) => Promise<FetchResult>;
  again?: string[];
}
export async function walk(held: Record<string, Held | (() => Held)>, o: WalkOptions = {}): Promise<Walk & { asked: string[]; waits: number[] }> {
  const asked: string[] = [];
  const waits: number[] = [];
  const fetchImpl = (async (input: string | URL | Request) => {
    const url = String(input);
    asked.push(url);
    const at = held[url];
    const h = typeof at === "function" ? at() : (at ?? { status: 404 });
    if (h.to) return new Response(null, { status: 302, headers: { location: h.to } });
    if (h.raw !== undefined) return new Response(h.raw, { status: h.status ?? 200, headers: { "content-type": /\.txt$/.test(url) ? "text/plain" : "text/html" } });
    if (h.status) return new Response(null, { status: h.status });
    const links = Object.entries(h.links ?? {}).map(([to, text]) => `<a href="${to}">${text}</a>`).join("");
    return new Response(`<title>${h.title}</title><nav>${links}</nav><main>${(h.lines ?? []).map((l) => `<p>${l}</p>`).join("")}</main>`, { headers: { "content-type": "text/html" } });
  }) as typeof fetch;
  const gate = campusGate(fetchImpl);
  let clock = 0;
  const fetcher = createFetcher({ userAgent: "TestBot/1.0", fetchImpl: gate.fetchFor(campus), now: () => clock, sleep: async (ms) => void (clock += ms) });
  const result = await walkCampus(
    campus,
    { fetcher, today: TODAY, out: o.out ?? (() => false), late: o.late, sleep: o.sleep ?? (async (ms) => void waits.push(ms)), browser: o.browser },
    { again: o.again, letFile: gate.letFile },
  );
  return { ...result, asked, waits };
}
export const outcomes = (w: Walk): Record<string, Visit["outcome"]> => Object.fromEntries(w.visits.map((v) => [v.url, v.outcome]));
export const saved = (url: string, title: string, lines: string[], readOn = TODAY): FinderPage => ({ url, title, lines, readOn });
