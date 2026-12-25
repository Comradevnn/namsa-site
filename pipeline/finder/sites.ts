// The official sites the finder may enter (data/finder/sites.json). Each starts at a front page or a general
// section page, never at a page that is itself an answer: finding that page is the finder's job.
import { readFileSync } from "node:fs";
import { z } from "zod";
import { safeUrl } from "../fetch";

const SITES_FILE = "data/finder/sites.json";

export const siteSchema = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/), // also a file name
    start: z.array(z.string().refine((u) => safeUrl(u) !== undefined, "Not a public web address")).min(1),
    /** Path prefixes to stay inside, on the start pages' own hosts. None means the whole host. */
    within: z.array(z.string().startsWith("/")).optional(),
    /** Other hosts of the same organisation. */
    hosts: z.array(z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/)).optional(),
    /** The main language first. */
    lang: z.array(z.enum(["en", "ms"])).min(1),
    subject: z.enum(["sponsor", "services", "tax", "transfer", "work", "summer", "term_abroad"]),
    /** Words that by themselves make a page here worth a person's look. */
    words: z.array(z.string().min(3).max(60).regex(/\p{L}/u)).optional(),
  })
  .refine((s) => s.start.every((u) => isInside(u, s)), "A start page lies outside `within`");
export const sitesSchema = z.array(siteSchema).refine((all) => new Set(all.map((s) => s.id)).size === all.length, "Two sites share an id");
export type Site = z.infer<typeof siteSchema>;

interface Bounds {
  start: string[];
  within?: string[];
  hosts?: string[];
}

/** `www.` or not, it is the same site. */
export const bareHost = (url: URL): string => url.hostname.toLowerCase().replace(/\.+$/, "").replace(/^www\./, "");

/** Whether an address belongs to the site: its own hosts (and prefixes), or a sister host. */
export function isInside(address: string, site: Bounds): boolean {
  const url = safeUrl(address);
  if (!url || url.port || url.username || url.password) return false;
  const host = bareHost(url);
  if (site.hosts?.some((h) => h.replace(/^www\./, "") === host)) return true;
  if (!site.start.some((s) => bareHost(new URL(s)) === host)) return false;
  if (!site.within) return true;
  const path = url.pathname.toLowerCase();
  return site.within.some((prefix) => {
    const p = prefix.toLowerCase().replace(/\/+$/, "");
    return path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}.`);
  });
}

export function readSites(file = SITES_FILE): Site[] {
  return sitesSchema.parse(JSON.parse(readFileSync(file, "utf8")));
}
