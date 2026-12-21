import { defineConfig, devices } from "@playwright/test";

// E2E_PART=site or E2E_PART=fixtures runs one half with only the server it needs (give each half its own
// --output folder when both run at once). Unset, both run.
const part = process.env.E2E_PART;
const siteProjects = [
  { name: "desktop", testIgnore: "fixtures/**", use: { ...devices["Desktop Chrome"] } },
  {
    name: "mobile",
    testIgnore: "fixtures/**",
    use: { browserName: "chromium" as const, viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
  },
];
// The filled pages, from the dev server with made-up data (never from the built site).
const fixtureProjects = [
  {
    name: "fixtures",
    testMatch: "fixtures/**/*.spec.ts",
    use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:4333" },
  },
];
const siteServer = {
  command: "npm run preview -- --host 127.0.0.1 --port 4331",
  url: "http://127.0.0.1:4331/namsa-site/",
  reuseExistingServer: false,
};
const fixtureServer = {
  command: "npm run dev:fixtures -- --host 127.0.0.1 --port 4333",
  url: "http://127.0.0.1:4333/namsa-site/resources/programs/",
  reuseExistingServer: false,
  timeout: 120_000,
};

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  use: { baseURL: "http://127.0.0.1:4331" },
  projects: [...(part === "fixtures" ? [] : siteProjects), ...(part === "site" ? [] : fixtureProjects)],
  webServer: [...(part === "fixtures" ? [] : [siteServer]), ...(part === "site" ? [] : [fixtureServer])],
});
