// Against the dev server with made-up programs: a row's "Add to calendar" and its feed.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const URL = "/namsa-site/resources/programs/";

for (const size of [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
]) {
  test(`${size.width}: a row's "Add to calendar" opens and its feed has an event`, async ({ page, request }) => {
    await page.setViewportSize(size);
    await page.goto(URL);
    const row = page.locator("#p-example-summer-session");
    const control = row.locator(".side .add-cal");
    const before = (await row.boundingBox())!.width;
    await control.locator("summary").click();
    await expect(control.getByRole("link", { name: /^Subscribe \(keeps up with changes\)/ })).toBeVisible();
    await expect(control.locator("code")).toContainText("/resources/calendar/programs/example-summer-session.ics");
    expect((await row.boundingBox())!.width).toBe(before);
    // The taller row must not stretch the eligibility pill in the next column.
    expect((await row.locator(".main .elig").boundingBox())!.height).toBeLessThan(40);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    const href = await control.getByRole("link", { name: /^Download \.ics/ }).getAttribute("href");
    const res = await request.get(href!);
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain("BEGIN:VEVENT");

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
  });
}

test("the drawer's own copy of \"Add to calendar\" works", async ({ page }) => {
  await page.goto(`${URL}?p=example-summer-session`);
  const control = page.getByRole("dialog").locator(".add-cal");
  await control.locator("summary").click();
  await expect(control.getByRole("link", { name: /^Subscribe \(keeps up with changes\)/ })).toBeVisible();
});
