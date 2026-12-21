// The browser fallback for JavaScript shells (HANDOFF §7.2). Chromium is loaded only when a source needs it.
// The caller has already checked robots.txt and waited out the per-host gap for this URL (pass the finalUrl
// of the plain fetch, so that redirects have been checked too).
import { safeUrl, type FetchResult } from "./fetch";

const MAX_BYTES = 3_000_000;
const SKIP = new Set(["image", "font", "media"]);

export async function browserPage(url: string, { userAgent, timeoutMs = 20_000 }: { userAgent: string; timeoutMs?: number }): Promise<FetchResult> {
  const base = { url, fetcher: "browser" } as const;
  if (!safeUrl(url)) return { ...base, outcome: "network" };
  try {
    const { chromium } = await import("@playwright/test");
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ userAgent });
      const page = await context.newPage();
      // A page's own scripts must not reach local or numeric addresses.
      await page.route("**/*", (route) => {
        const request = route.request();
        return SKIP.has(request.resourceType()) || !safeUrl(request.url()) ? route.abort() : route.continue();
      });
      const response = await page.goto(url, { waitUntil: "load", timeout: timeoutMs });
      await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
      if (!response || !safeUrl(page.url())) return { ...base, outcome: "network" };
      const httpStatus = response.status();
      const result = { ...base, finalUrl: page.url(), httpStatus };
      if (httpStatus === 403 || httpStatus === 429) return { ...result, outcome: "blocked" };
      if (httpStatus >= 400) return { ...result, outcome: "http_error" };
      const type = (response.headers()["content-type"] ?? "").split(";")[0]!.trim().toLowerCase();
      if (type && type !== "text/html" && type !== "application/xhtml+xml") return { ...result, outcome: "not_html" };
      const body = await page.content();
      if (Buffer.byteLength(body) > MAX_BYTES) return { ...result, outcome: "too_large" };
      return { ...result, outcome: "ok", body };
    } finally {
      await browser.close();
    }
  } catch (error) {
    return { ...base, outcome: error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network" };
  }
}
