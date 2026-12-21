import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("home page loads and has no serious accessibility violations", async ({ page }) => {
  await page.goto("/namsa-site/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("NAMSA's new home is being built");
  const results = await new AxeBuilder({ page }).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad).toEqual([]);
});
