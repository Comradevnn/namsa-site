import { describe, expect, it } from "vitest";
import { getRssString, type RSSFeedItem } from "@astrojs/rss";
import { load } from "cheerio";
import { selectPolicies } from "../src/lib/policy";
import { loadFixtureChecks, loadFixturePolicies, loadFixtureSources, loadFixtureUpdates } from "../src/lib/program-fixtures";
import { policyItems, updateItems, UPDATES_FEED_LIMIT } from "../src/lib/rss";
import { absoluteUrl } from "../src/lib/site-url";
import type { VisibleUpdate } from "../src/lib/updates";

const policies = selectPolicies(loadFixturePolicies(), loadFixtureSources(), loadFixtureChecks());
const updates: VisibleUpdate[] = loadFixtureUpdates().map((entry) => ({ entry, route: "/resources/updates/" }));

async function parse(items: RSSFeedItem[]) {
  const xml = await getRssString({ title: "t", description: "d", site: absoluteUrl("/resources/updates/"), items });
  return { xml, $: load(xml, { xmlMode: true }) };
}

describe("updates feed", () => {
  it("has a full link, a stable guid that isn't a permalink, and the source", async () => {
    const { $ } = await parse(updateItems(updates));
    const first = $("item").first();
    expect($("item")).toHaveLength(updates.length);
    expect(first.find("title").text()).toBe(updates[0]!.entry.summary);
    expect(first.find("link").text()).toBe(absoluteUrl("/resources/updates/"));
    expect(first.find("guid").attr("isPermaLink")).toBe("false");
    expect(first.find("guid").text()).toMatch(/^update-\d{4}-\d{2}-\d{2}-/);
    expect(first.find("description").text()).toContain(`Source: ${updates[0]!.entry.sourceUrl}`);
    expect($("channel > link").text()).toBe(absoluteUrl("/resources/updates/"));
    const ids = $("guid").map((_, e) => $(e).text()).get();
    expect(new Set(ids).size).toBe(ids.length);
    expect(updateItems(updates).map((i) => i.customData)).toEqual(updateItems(updates).map((i) => i.customData));
  });

  it("stops at the newest 50", () => {
    const many = Array.from({ length: 60 }, () => updates[0]!);
    expect(updateItems(many)).toHaveLength(UPDATES_FEED_LIMIT);
  });

  it("keeps hostile text as text", async () => {
    const summary = "<script>alert(1)</script> ]]> & <![CDATA[x";
    const hostile = { route: "/resources/updates/", entry: { ...updates[0]!.entry, summary } };
    const { xml, $ } = await parse(updateItems([hostile]));
    expect(xml).not.toContain("<script");
    expect(xml).not.toContain("<![CDATA[");
    expect($("item")).toHaveLength(1);
    expect($("item > title").text()).toBe(summary);
    // A feed reader renders the description as HTML, so it must still be escaped after XML decoding.
    const description = $("item > description").text();
    expect(description).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(description).not.toContain("<");
  });
});

describe("policy feed", () => {
  it("titles with the status, dates by review, and lists the sources and pending note", async () => {
    const { $ } = await parse(policyItems(policies));
    expect($("item")).toHaveLength(4);
    const item = $("item").filter((_, e) => $(e).find("guid").text() === "policy-example-campus-parking-fee-2026-12-15");
    expect(item.find("title").text()).toBe("Sample proposal: a made-up campus parking fee: Proposed, not in effect");
    expect(item.find("link").text()).toBe(absoluteUrl("/resources/immigration/#policy-example-campus-parking-fee"));
    expect(item.find("pubDate").text()).toBe("Tue, 15 Dec 2026 00:00:00 GMT");
    const description = item.find("description").text();
    for (const part of ["Reviewed 15 Dec 2026.", "A source changed on 17 Dec 2026. Update pending review.", "What to do:", "https://www.example.gov/sample/example-campus-parking-fee/"]) {
      expect(description).toContain(part);
    }
    expect($.text()).not.toContain("unpublished");
  });
});
