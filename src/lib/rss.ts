// Feed items for /resources/updates/feed.xml and /resources/immigration/feed.xml. Pure: the endpoints
// hand in what `loadLive()` returned, so only approved entries reach a feed. Feed readers render a
// description as HTML, so its text is HTML-escaped here and the XML builder escapes it once more.
import type { RSSFeedItem } from "@astrojs/rss";
import { formatDate } from "./dates";
import { policyRoute, type PublishedPolicy } from "./policy";
import { STATUS_TEXT } from "./policy-status";
import { absoluteUrl } from "./site-url";
import type { VisibleUpdate } from "./updates";

export const UPDATES_FEED_LIMIT = 50;

/** Drops the characters XML 1.0 can't carry at all. */
function clean(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
}

function escapeText(text: string): string {
  return clean(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const guid = (id: string) => `<guid isPermaLink="false">${escapeText(id)}</guid>`;
const paragraphs = (lines: string[]) => lines.map(escapeText).join("\n\n");

/** A short stable fingerprint (FNV-1a), so two entries about one thing on one day keep separate ids. */
function fingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

/** The newest changes; `updates` is already newest first. */
export function updateItems(updates: VisibleUpdate[]): RSSFeedItem[] {
  return updates.slice(0, UPDATES_FEED_LIMIT).map(({ entry, route }) => ({
    title: clean(entry.summary),
    link: absoluteUrl(route),
    pubDate: new Date(`${entry.date}T00:00:00Z`),
    description: paragraphs([entry.summary, `Source: ${entry.sourceUrl}`]),
    customData: guid(`update-${entry.date}-${entry.entityType}-${entry.entitySlug}-${fingerprint(entry.summary)}`),
  }));
}

export function policyItems(policies: PublishedPolicy[]): RSSFeedItem[] {
  return policies.map(({ item, check }) => ({
    title: clean(`${item.title}: ${STATUS_TEXT[item.status]}`),
    link: absoluteUrl(policyRoute(item.slug)),
    // A published item always has a review date (the schema and the display rule both require it).
    pubDate: new Date(`${item.verifiedAt}T00:00:00Z`),
    description: paragraphs([
      item.summary,
      `What to do: ${item.whatToDo}`,
      `Reviewed ${formatDate(item.verifiedAt!)}.`,
      ...(check.pending ? [check.pending.text] : []),
      ...item.officialSources.map((s) => `Official source: ${s.label} ${s.url}`),
    ]),
    customData: guid(`policy-${item.slug}-${item.verifiedAt}`),
  }));
}
