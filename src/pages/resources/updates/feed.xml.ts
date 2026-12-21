import rss from "@astrojs/rss";
import { loadLive } from "../../../lib/live-data";
import { updateItems } from "../../../lib/rss";
import { absoluteUrl } from "../../../lib/site-url";

export async function GET() {
  const { updates } = await loadLive();
  return rss({
    title: "NAMSA Resource Hub: updates",
    description: "Approved changes to programs, immigration policy items and pages, each with its source.",
    site: absoluteUrl("/resources/updates/"),
    items: updateItems(updates),
  });
}
