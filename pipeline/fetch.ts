// The polite fetcher (HANDOFF §7.2): identifies the bot, obeys robots.txt, spaces requests to a host,
// and turns every failure into an outcome. Whatever it returns is untrusted text.
import robotsParser from "robots-parser";

export type FetchOutcome = "ok" | "blocked" | "robots" | "http_error" | "timeout" | "network" | "too_large" | "not_html";

export interface FetchResult {
  url: string;
  finalUrl?: string;
  outcome: FetchOutcome;
  httpStatus?: number;
  body?: string;
  fetcher: "fetch" | "browser";
}

export interface PdfResult {
  url: string;
  finalUrl?: string;
  outcome: FetchOutcome | "not_pdf";
  httpStatus?: number;
  bytes?: Uint8Array;
}

export interface FetcherOptions {
  userAgent: string;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  timeoutMs?: number;
  minGapMs?: number;
  concurrency?: number;
  maxBytes?: number;
}

const MAX_HOPS = 5;
const MAX_PDF_BYTES = 10_000_000;
const MAX_CRAWL_DELAY_MS = 30_000;
const HTML_TYPES = new Set(["text/html", "application/xhtml+xml"]);

/** Page URLs come from data files, so only named public web hosts are ever requested. */
export function safeUrl(input: string): URL | undefined {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return undefined;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
  const host = url.hostname.replace(/\.+$/, "");
  const isIp = host.startsWith("[") || /^\d+(\.\d+){3}$/.test(host);
  if (isIp || !host.includes(".") || host.endsWith(".localhost")) return undefined;
  return url;
}

interface Reply {
  outcome: FetchOutcome;
  httpStatus?: number;
  body?: string;
  bytes?: Uint8Array;
  location?: string;
}

interface ReadOptions {
  accept: string;
  htmlOnly?: boolean;
  /** Keep the first maxBytes instead of giving up (robots.txt). */
  truncate?: boolean;
  /** Give the bytes back undecoded, under a cap of their own (PDFs). */
  rawUpTo?: number;
}

interface Rules {
  allows(url: string): boolean;
}

const ALLOW_ALL: Rules = { allows: () => true };
const DENY_ALL: Rules = { allows: () => false };

function decode(bytes: Uint8Array, contentType: string): string {
  const charset = /charset\s*=\s*["']?([^\s;"']+)/i.exec(contentType)?.[1];
  try {
    return new TextDecoder(charset ?? "utf-8").decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

export function createFetcher(o: FetcherOptions) {
  const fetchImpl = o.fetchImpl ?? fetch;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const now = o.now ?? Date.now;
  const timeoutMs = o.timeoutMs ?? 20_000;
  const minGapMs = o.minGapMs ?? 1000;
  const concurrency = Math.max(1, o.concurrency ?? 4);
  const maxBytes = o.maxBytes ?? 3_000_000;

  const hosts = new Map<string, { turn: Promise<void>; lastStart?: number; gap: number }>();
  const robots = new Map<string, Promise<Rules>>();
  const waiting: (() => void)[] = [];
  let inFlight = 0;

  function hostState(host: string) {
    let state = hosts.get(host);
    if (!state) hosts.set(host, (state = { turn: Promise.resolve(), gap: minGapMs }));
    return state;
  }

  async function acquire(): Promise<void> {
    if (inFlight < concurrency) inFlight++;
    else await new Promise<void>((resolve) => waiting.push(resolve)); // the slot is handed over
  }

  function release(): void {
    const next = waiting.shift();
    if (next) next();
    else inFlight--;
  }

  /** Waits for this host's turn and a free slot. The caller must call release(). */
  function start(host: string): Promise<void> {
    const state = hostState(host);
    const mine = state.turn.then(async () => {
      while (state.lastStart !== undefined && now() < state.lastStart + state.gap) {
        await sleep(state.lastStart + state.gap - now());
      }
      await acquire();
      state.lastStart = now();
    });
    state.turn = mine.catch(() => undefined);
    return mine;
  }

  /** One request and its body, under one timeout. Never follows a redirect. */
  async function attempt(url: URL, read: ReadOptions): Promise<Reply> {
    await start(url.host);
    const cap = read.rawUpTo ?? maxBytes;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("timeout"));
      }, timeoutMs);
    });
    timedOut.catch(() => undefined);
    let status: number | undefined;
    try {
      const res = await Promise.race([
        fetchImpl(url.href, { redirect: "manual", signal: controller.signal, headers: { "User-Agent": o.userAgent, Accept: read.accept } }),
        timedOut,
      ]);
      status = res.status;
      const drop = (reply: Reply): Reply => {
        res.body?.cancel().catch(() => undefined);
        return reply;
      };
      if (status >= 300 && status < 400) {
        const location = res.headers.get("location");
        return drop(location ? { outcome: "ok", httpStatus: status, location } : { outcome: "http_error", httpStatus: status });
      }
      if (status === 403 || status === 429) return drop({ outcome: "blocked", httpStatus: status });
      if (status < 200 || status >= 300) return drop({ outcome: "http_error", httpStatus: status });
      const contentType = res.headers.get("content-type") ?? "";
      const mime = contentType.split(";")[0]!.trim().toLowerCase();
      if (read.htmlOnly && mime && !HTML_TYPES.has(mime)) return drop({ outcome: "not_html", httpStatus: status });
      if (!read.truncate && Number(res.headers.get("content-length")) > cap) return drop({ outcome: "too_large", httpStatus: status });

      const chunks: Uint8Array[] = [];
      let size = 0;
      const reader = res.body?.getReader();
      while (reader) {
        const { done, value } = await Promise.race([reader.read(), timedOut]);
        if (done) break;
        chunks.push(value);
        size += value.byteLength;
        if (size > cap) {
          reader.cancel().catch(() => undefined);
          if (!read.truncate) return { outcome: "too_large", httpStatus: status };
          break;
        }
      }
      const bytes = Buffer.concat(chunks).subarray(0, cap);
      if (read.rawUpTo !== undefined) return { outcome: "ok", httpStatus: status, bytes };
      return { outcome: "ok", httpStatus: status, body: decode(bytes, contentType) };
    } catch {
      const outcome: FetchOutcome = controller.signal.aborted ? "timeout" : "network";
      return status === undefined ? { outcome } : { outcome, httpStatus: status };
    } finally {
      clearTimeout(timer);
      release();
    }
  }

  /** One retry after a 5xx or a timeout; nothing else is retried. */
  async function request(url: URL, read: ReadOptions): Promise<Reply> {
    const first = await attempt(url, read);
    const retry = first.outcome === "timeout" || (first.outcome === "http_error" && (first.httpStatus ?? 0) >= 500);
    return retry ? attempt(url, read) : first;
  }

  async function loadRules(origin: string): Promise<Rules> {
    const robotsUrl = `${origin}/robots.txt`;
    let url = safeUrl(robotsUrl);
    for (let hop = 0; url && hop <= MAX_HOPS; hop++) {
      const reply = await request(url, { accept: "text/plain,*/*;q=0.5", truncate: true });
      if (reply.location !== undefined) {
        url = resolve(reply.location, url);
        continue;
      }
      const status = reply.httpStatus ?? 0;
      if (reply.outcome === "ok") {
        const parsed = robotsParser(robotsUrl, reply.body ?? "");
        const delay = parsed.getCrawlDelay(o.userAgent);
        if (delay !== undefined && delay > 0) {
          const state = hostState(new URL(origin).host);
          state.gap = Math.max(state.gap, Math.min(delay * 1000, MAX_CRAWL_DELAY_MS));
        }
        return { allows: (target) => parsed.isAllowed(target, o.userAgent) === true };
      }
      // No robots.txt means no rules; a refusal or a server in trouble means stay away.
      const absent = status >= 400 && status < 500 && status !== 401 && status !== 403 && status !== 429;
      return absent ? ALLOW_ALL : DENY_ALL;
    }
    return DENY_ALL;
  }

  function resolve(location: string, base: URL): URL | undefined {
    try {
      return safeUrl(new URL(location, base).href);
    } catch {
      return undefined;
    }
  }

  async function allows(url: URL): Promise<boolean> {
    let rules = robots.get(url.origin);
    if (!rules) robots.set(url.origin, (rules = loadRules(url.origin).catch(() => DENY_ALL)));
    return (await rules).allows(url.href);
  }

  /** Follows redirects by hand, so every hop is checked against its own origin's robots.txt. */
  async function follow(input: string, read: ReadOptions): Promise<Reply & { finalUrl?: string }> {
    let url = safeUrl(input);
    if (!url) return { outcome: "network" };
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      if (!(await allows(url))) return { outcome: "robots", finalUrl: url.href };
      const reply = await request(url, read);
      if (reply.location === undefined) return { ...reply, finalUrl: url.href };
      const next = resolve(reply.location, url);
      if (!next) return { outcome: "network", finalUrl: url.href };
      url = next;
    }
    return { outcome: "http_error", finalUrl: url.href };
  }

  return {
    async page(url: string): Promise<FetchResult> {
      try {
        const reply = await follow(url, { accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1", htmlOnly: true });
        return { url, ...reply, fetcher: "fetch" };
      } catch {
        return { url, outcome: "network", fetcher: "fetch" };
      }
    },

    /** The bytes of a PDF, under the same rules as a page. A file that doesn't start like a PDF is not kept. */
    async pdf(url: string): Promise<PdfResult> {
      try {
        const { bytes, ...reply } = await follow(url, { accept: "application/pdf", rawUpTo: MAX_PDF_BYTES });
        if (reply.outcome !== "ok") return { url, ...reply };
        const isPdf = Buffer.from(bytes ?? []).subarray(0, 5).toString("latin1") === "%PDF-";
        return isPdf ? { url, ...reply, bytes } : { url, ...reply, outcome: "not_pdf" };
      } catch {
        return { url, outcome: "network" };
      }
    },

    async json(url: string): Promise<{ outcome: FetchOutcome; httpStatus?: number; data?: unknown }> {
      try {
        const { outcome, httpStatus, body } = await follow(url, { accept: "application/json" });
        const status = httpStatus === undefined ? {} : { httpStatus };
        if (outcome !== "ok") return { outcome, ...status };
        try {
          return { outcome, ...status, data: JSON.parse(body ?? "") as unknown };
        } catch {
          return { outcome: "http_error", ...status };
        }
      } catch {
        return { outcome: "network" };
      }
    },

    async allowed(input: string): Promise<boolean> {
      const url = safeUrl(input);
      if (!url) return false;
      try {
        return await allows(url);
      } catch {
        return false;
      }
    },
  };
}
