import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function load() {
  vi.resetModules();
  return import("../src/config/site");
}

describe("site config", () => {
  beforeEach(() => {
    for (const k of ["GITHUB_REPOSITORY", "SITE_URL", "BASE_PATH", "ASSIST_PROVIDER"]) vi.stubEnv(k, undefined);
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
});
