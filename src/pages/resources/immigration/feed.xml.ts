import rss from "@astrojs/rss";
import { loadLive } from "../../../lib/live-data";
import { policyItems } from "../../../lib/rss";
import { absoluteUrl } from "../../../lib/site-url";

export async function GET() {
  const { policies } = await loadLive();
  return rss({
    title: "NAMSA Resource Hub: immigration policy",
    description: "Policy items checked by a NAMSA volunteer, each with its status and official sources.",
    site: absoluteUrl("/resources/immigration/"),
    items: policyItems(policies),
  });
}
