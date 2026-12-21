import { describe, expect, it } from "vitest";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import PolicyCard from "../src/components/PolicyCard.astro";
import PolicyTeaser from "../src/components/PolicyTeaser.astro";
import StatusChip from "../src/components/StatusChip.astro";
import { selectPolicies } from "../src/lib/policy";
import { STATUS_TEXT } from "../src/lib/policy-status";
import { loadFixtureChecks, loadFixturePolicies, loadFixtureSources } from "../src/lib/program-fixtures";
import { POLICY_STATUSES } from "../src/lib/schemas";

const all = selectPolicies(loadFixturePolicies(), loadFixtureSources(), loadFixtureChecks());
const bySlug = (slug: string) => all.find((p) => p.item.slug === slug)!;

async function render(component: Parameters<AstroContainer["renderToString"]>[0], props: Record<string, unknown>) {
  const container = await AstroContainer.create();
  return (await container.renderToString(component, { props })).replace(/ data-astro-[\w-]+(="[^"]*")?/g, "");
}

describe("StatusChip", () => {
  it("shows the exact words and an icon for every status", async () => {
    for (const status of POLICY_STATUSES) {
      const html = await render(StatusChip, { status });
      expect(html).toContain(STATUS_TEXT[status]);
      expect(html).toContain("<svg");
      const form = status === "in_effect" ? "filled" : status === "unclear" ? "dotted" : "outline";
      expect(html).toContain(`status-chip ${form}`);
    }
  });
});

describe("PolicyCard", () => {
  it("has the anchor, review date, sources, trackers and timeline", async () => {
    const p = bySlug("example-library-card-form");
    const html = await render(PolicyCard, { ...p, headingLevel: 4 });
    expect(html).toContain('id="policy-example-library-card-form"');
    expect(html).toContain("<h4");
    expect(html).toContain("15 Dec 2026");
    expect(html).toContain(`href="${p.item.officialSources[0]!.url}"`);
    expect(html).toContain("Who it affects");
    expect(html).toContain("What to do");
    expect(html).toContain("Trackers (not official):");
    expect(html).toContain("<details");
    // The official source is not inside the disclosure.
    expect(html.indexOf(p.item.officialSources[0]!.url)).toBeLessThan(html.indexOf("<details"));
    expect(html).not.toContain("Update pending review");
  });

  it("shows the pending note with its date in a time element", async () => {
    const html = await render(PolicyCard, { ...bySlug("example-campus-parking-fee") });
    expect(html).toMatch(/A source changed on <time class="mono" datetime="2026-12-17">17 Dec 2026<\/time>\. Update pending review\./);
  });

  it("omits an empty timeline and keeps hostile text as text", async () => {
    const p = bySlug("example-stamp-colour");
    const html = await render(PolicyCard, { check: p.check, item: { ...p.item, summary: "<script>alert(1)</script> ]]>" } });
    expect(html).not.toContain("<details");
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("PolicyTeaser", () => {
  it("is never given the unpublished item", () => {
    expect(all.map((p) => p.item.slug)).not.toContain("example-unpublished-item");
    expect(all).toHaveLength(4);
  });

  it("lists up to max items, each with its checked line and source", async () => {
    const html = await render(PolicyTeaser, { policies: all });
    expect(html.match(/<li/g)).toHaveLength(3);
    expect(html.match(/Reviewed/g)).toHaveLength(3);
    expect(html.match(/Source: example\./g)).toHaveLength(3);
    expect(html).toContain("/resources/immigration/#policy-example-library-card-form");
    expect((await render(PolicyTeaser, { policies: all, max: 1 })).match(/<li/g)).toHaveLength(1);
  });

  it("renders nothing when there are no items", async () => {
    const html = await render(PolicyTeaser, { policies: [] });
    expect(html).not.toContain("policy-teaser");
  });
});
