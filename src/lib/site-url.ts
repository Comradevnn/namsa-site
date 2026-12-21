// Full addresses for things that leave the site: feeds, calendar events, copyable links.
import { site } from "../config/site";

/** The full public URL of a root-relative hub route such as "/resources/updates/". */
export function absoluteUrl(route: string, siteUrl: string = site.siteUrl): string {
  return new URL(route.replace(/^\/+/, ""), siteUrl).href;
}
