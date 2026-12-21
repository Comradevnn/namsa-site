import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const BASE = "/namsa-site/";
const PATHWAYS = [
  "cc-adtp-transfer",
  "university-transfer",
  "summer-programs",
  "study-abroad",
  "exchange-programs",
  "undergraduate-research",
];

test("every calendar feed answers with a calendar", async ({ request }) => {
  for (const feed of ["all", ...PATHWAYS]) {
    const res = await request.get(`${BASE}resources/calendar/${feed}.ics`);
    expect(res.status(), feed).toBe(200);
    expect(res.headers()["content-type"], feed).toContain("text/calendar");
    const body = await res.text();
    expect(body.startsWith("BEGIN:VCALENDAR\r\n"), feed).toBe(true);
    expect(body, feed).toContain("X-WR-CALNAME:NAMSA deadlines: ");
  }
});

for (const size of [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
]) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test("the Subscribe page's feed links resolve and it has no serious axe violations", async ({ page, request }) => {
      await page.goto(`${BASE}resources/subscribe/`);
      const main = page.getByRole("main");
      await expect(main.getByRole("link", { name: /^Subscribe ?:/ })).toHaveCount(7);
      for (const link of await main.getByRole("link", { name: /^Subscribe ?:/ }).all()) {
        await expect(link).toHaveAttribute("href", /^webcal:\/\/.+\.ics$/);
      }
      await expect(main.getByRole("link", { name: /^Download \.ics ?:/ })).toHaveCount(7);
      const hrefs = await main.locator("a[href]").evaluateAll((links) => links.map((a) => a.getAttribute("href")!));
      const internal = hrefs.filter((h) => h.startsWith("/"));
      expect(internal.filter((h) => h.endsWith(".xml"))).toHaveLength(2);
      for (const href of internal) {
        expect(href.startsWith(BASE), href).toBe(true);
        expect((await request.get(href)).status(), href).toBe(200);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
    });
  });
}
