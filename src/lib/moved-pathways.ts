// The six pathway pages the hub had until December 2026 became three. Their old addresses still work:
// astro.config.ts builds a redirect page for each, and vercel.json does the same for their calendar feeds.
import { prefixBase } from "./paths";

/** Old pathway slug to the slug of the page that replaced it. */
export const MOVED_PATHWAYS: Readonly<Record<string, string>> = {
  "cc-adtp-transfer": "transfer",
  "university-transfer": "transfer",
  "summer-programs": "summer",
  "undergraduate-research": "summer",
  "study-abroad": "term-abroad",
  "exchange-programs": "term-abroad",
};

const route = (slug: string) => `/resources/pathways/${slug}/`;

/** Astro's `redirects` option. Astro adds the base path to the old address but not to the target. */
export function pathwayRedirects(base: string): Record<string, string> {
  return Object.fromEntries(Object.entries(MOVED_PATHWAYS).map(([from, to]) => [route(from), prefixBase(base, route(to))]));
}
