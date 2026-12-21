import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("root page loads, links to the hub and has no serious accessibility violations", async ({
  page,
}) => {
  await page.goto("/namsa-site/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "NAMSA's new home is being built",
  );
  await expect(page.getByRole("link", { name: /NAMSA Resource Hub/ }).first()).toHaveAttribute(
    "href",
    "/namsa-site/resources/",
  );
  await expect(page.getByRole("link", { name: /mynamsa\.org/ }).first()).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad).toEqual([]);
});

const sizes = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 375, height: 812 },
];

for (const size of sizes) {
  test(`shell works at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/namsa-site/");
    await expect(page.getByRole("img", { name: /NAMSA, National Assembly/ })).toBeVisible();
    if (size.width < 768) {
      await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
      await page.getByText("Menu", { exact: true }).click();
    }
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Programs" }).first()).toBeVisible();
    await expect(
      page.getByText("Always confirm with the official source and your school."),
    ).toBeVisible();
    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(fits).toBe(true);
    const results = await new AxeBuilder({ page }).analyze();
    const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad).toEqual([]);
  });
}

test("Tab from the top reaches the skip link first", async ({ page }) => {
  await page.goto("/namsa-site/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
});
