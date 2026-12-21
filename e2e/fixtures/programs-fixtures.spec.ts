// Runs against `astro dev` with NAMSA_FIXTURES=1 (the "fixtures" Playwright project, port 4333).
// The programs are made up; this checks the filled directory's filters and drawer.
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const URL = "/namsa-site/resources/programs/";
const NAME = "Example Summer Session";

async function serious(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
}

test.beforeEach(async ({ page }) => {
  await page.goto(URL);
  await expect(page.getByText("Sample programs for design review. Not real programs.")).toBeVisible();
  // The filters stay hidden until the island starts.
  await expect(page.getByRole("search", { name: "Filter programs" })).toBeVisible();
});

test("the filter changes the count and the month groups", async ({ page }) => {
  const count = page.locator("#result-count");
  await expect(count).toHaveText("8 programs");
  await page.getByLabel("Open to F-1 students only").check();
  await expect(count).toHaveText("3 programs");
  await page.getByLabel("Search programs").fill("zzz nothing");
  await expect(count).toHaveText("0 programs");
  await expect(page.getByText("No programs match these filters.")).toBeVisible();
  await page.locator("#no-match-reset").click();
  await expect(count).toHaveText("8 programs");
  await page.getByLabel("Sort by").selectOption("name");
  await expect(page.locator("#flat-list article").first()).toContainText("Example Exchange Partner Term");
});

test("a name opens the drawer, and Esc closes it and returns focus", async ({ page }) => {
  const link = page.getByRole("link", { name: NAME, exact: true });
  await link.click();
  const drawer = page.getByRole("dialog", { name: NAME });
  await expect(drawer).toBeVisible();
  await expect(page).toHaveURL(/\?p=example-summer-session$/);
  await expect(drawer.getByText("Students from any country may enroll in summer courses as visiting students.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(page).not.toHaveURL(/\?p=/);
  await expect(link).toBeFocused();
});

test("?p= opens the drawer on load, and back closes it", async ({ page }) => {
  await page.goto(`${URL}?p=example-research-internship`);
  const drawer = page.getByRole("dialog", { name: "Example Research Internship" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText("Paid and off-campus? You'll usually need CPT; ask your DSO")).toBeVisible();
  await page.getByRole("button", { name: "Close program details" }).click();
  await expect(drawer).toBeHidden();
  await expect(page).not.toHaveURL(/\?p=/);
});

test("the drawer and the list have no serious axe violations", async ({ page }) => {
  expect(await serious(page)).toEqual([]);
  await page.getByRole("link", { name: NAME, exact: true }).click();
  await expect(page.getByRole("dialog", { name: NAME })).toBeVisible();
  expect(await serious(page)).toEqual([]);
});
