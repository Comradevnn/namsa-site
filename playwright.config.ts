import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://127.0.0.1:4331" },
  projects: [
    { name: "desktop", testIgnore: "fixtures/**", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      testIgnore: "fixtures/**",
      use: {
        browserName: "chromium",
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
    },
    // The filled directory, from the dev server with made-up programs (never from the built site).
    {
      name: "fixtures",
      testMatch: "fixtures/**/*.spec.ts",
      use: { ...devices["Desktop Chrome"], baseURL: "http://127.0.0.1:4333" },
    },
  ],
  webServer: [
    {
      command: "npm run preview -- --host 127.0.0.1 --port 4331",
      url: "http://127.0.0.1:4331/namsa-site/",
      reuseExistingServer: false,
    },
    {
      command: "npm run dev:fixtures -- --host 127.0.0.1 --port 4333",
      url: "http://127.0.0.1:4333/namsa-site/resources/programs/",
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
