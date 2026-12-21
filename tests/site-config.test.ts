import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function load() {
  vi.resetModules();
  return import("../src/config/site");
}

describe("site config", () => {
  beforeEach(() => {
    for (const k of [
      "GITHUB_REPOSITORY",
      "GITHUB_ACTIONS",
      "SITE_URL",
      "BASE_PATH",
      "ASSIST_PROVIDER",
      "VERCEL",
      "VERCEL_PROJECT_PRODUCTION_URL",
      "VERCEL_GIT_REPO_OWNER",
      "VERCEL_GIT_REPO_SLUG",
    ])
      vi.stubEnv(k, undefined);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("has stand-in defaults", async () => {
    const { site, botUserAgent, hubName } = await load();
    expect(site.owner).toBe("OWNER");
    expect(site.repo).toBe("namsa-site");
    expect(site.siteUrl).toBe("https://owner.github.io/namsa-site/");
    expect(site.basePath).toBe("/namsa-site/");
    expect(site.customDomain).toBeNull();
    expect(site.publish).toBe(false);
    expect(site.assist.provider).toBe("none");
    expect(site.alerts.provider).toBe("none");
    expect(site.reportProblem.issueFormUrl).toBe(
      "https://github.com/OWNER/namsa-site/issues/new?template=report-problem.yml",
    );
    expect(hubName).toBe("NAMSA Resource Hub");
    expect(botUserAgent).toBe(
      "NAMSA-ResourceHub-Bot/1.0 (+https://owner.github.io/namsa-site/resources/about/#bot)",
    );
  });
  it("honours env overrides", async () => {
    vi.stubEnv("GITHUB_REPOSITORY", "Acme/hub");
    vi.stubEnv("ASSIST_PROVIDER", "ollama");
    vi.stubEnv("BASE_PATH", "/");
    const { site } = await load();
    expect(site.siteUrl).toBe("https://acme.github.io/hub/");
    expect(site.basePath).toBe("/");
    expect(site.assist.provider).toBe("ollama");
    vi.stubEnv("SITE_URL", "https://x.org/");
    expect((await load()).site.siteUrl).toBe("https://x.org/");
  });
  it("builds for the root of its own domain on Vercel", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "hub.example");
    vi.stubEnv("VERCEL_GIT_REPO_OWNER", "Acme");
    vi.stubEnv("VERCEL_GIT_REPO_SLUG", "hub");
    const { site, botUserAgent } = await load();
    expect(site.siteUrl).toBe("https://hub.example/");
    expect(site.basePath).toBe("/");
    expect(site.slug).toBe("Acme/hub");
    expect(botUserAgent).toBe(
      "NAMSA-ResourceHub-Bot/1.0 (+https://hub.example/resources/about/#bot)",
    );
  });
  it("points the bot at a page that exists when it runs in GitHub Actions", async () => {
    vi.stubEnv("GITHUB_ACTIONS", "true");
    vi.stubEnv("GITHUB_REPOSITORY", "Acme/hub");
    vi.stubEnv("SITE_URL", ""); // what an unset repository variable looks like
    expect((await load()).botUserAgent).toBe("NAMSA-ResourceHub-Bot/1.0 (+https://github.com/Acme/hub)");
    vi.stubEnv("SITE_URL", "https://x.org");
    expect((await load()).botUserAgent).toBe("NAMSA-ResourceHub-Bot/1.0 (+https://x.org/resources/about/#bot)");
  });
  it("lets SITE_URL and BASE_PATH win over Vercel's own values", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "hub.example");
    vi.stubEnv("SITE_URL", "https://x.org");
    vi.stubEnv("BASE_PATH", "/sub/");
    const { site } = await load();
    expect(site.siteUrl).toBe("https://x.org/");
    expect(site.basePath).toBe("/sub/");
  });
});
