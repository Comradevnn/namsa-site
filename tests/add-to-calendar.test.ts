import { describe, expect, it } from "vitest";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import AddToCalendar from "../src/components/AddToCalendar.astro";
import { loadFixturePrograms } from "../src/lib/program-fixtures";
import { absoluteUrl } from "../src/lib/site-url";
import type { Program } from "../src/lib/schemas";

const TODAY = "2026-12-21";
const program = loadFixturePrograms().find((p) => p.slug === "example-summer-session")!;
const render = async (p: Program, today = TODAY) =>
  (await AstroContainer.create()).renderToString(AddToCalendar, { props: { program: p, today } });
const at = (date: string | null, rolling = false): Program => ({
  ...program,
  deadlines: [{ label: "Fall", date, rolling, rawText: "", quote: "" }],
});

describe("AddToCalendar", () => {
  it("is a details with subscribe, download, the address and the how-to link", async () => {
    const html = await render(program);
    const route = "/resources/calendar/programs/example-summer-session.ics";
    const feed = absoluteUrl(route);
    expect(html).toContain("<details");
    expect(html).toContain("Add to calendar");
    expect(html).toMatch(/visually-hidden"[^>]*>: Example Summer Session</);
    expect(html).toContain(`href="${feed.replace(/^https:/, "webcal:")}"`);
    expect(html).toContain("Subscribe (keeps up with changes)");
    expect(html).toMatch(new RegExp(`href="[^"]*${route}" download`));
    expect(html).toMatch(new RegExp(`<code class="mono"[^>]*>${feed}</code>`));
    expect(html).toContain("In Google Calendar: Other calendars, then From URL, and paste this address.");
    expect(html).toContain('href="/resources/subscribe/"');
    expect(html).not.toMatch(/\sid="/);
  });

  it("shows for a deadline today and renders nothing without an upcoming date", async () => {
    expect(await render(at(TODAY))).toContain("<details");
    for (const p of [at("2026-12-20"), at(null), at(null, true), { ...program, deadlines: [] }]) {
      expect((await render(p)).trim()).toBe("");
    }
  });

  it("escapes the program name", async () => {
    const html = await render({ ...program, name: "<b>x</b>" });
    expect(html).not.toContain("<b>");
  });
});
