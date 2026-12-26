// What the campus finder keeps on this computer (data/proposals/campus/<id>/, not in git): the pages' text, what became
// of each address, and the sheet.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PATHS, safeName, toJson } from "../files";
import type { ChosenTopics } from "./campus-choose";
import type { Visit } from "./campus-crawl";
import type { Topic } from "./campus-topics";
import type { FinderPage } from "./types";

export const CAMPUS_OUT = `${PATHS.proposals}/campus`;

export interface ByHand {
  url: string;
  /** What the link was called. */
  text: string;
  why: string;
  /** The topic it was opened for. */
  topic: string;
}
export interface News {
  /** The day of the sheet this one is compared with. */
  since: string;
  added: { topic: Topic; url: string; text: string; newPage: boolean }[];
  changed: { url: string; was: string; now: string }[];
  gone: { url: string; text: string; why: "page not found" | "no longer on the page" }[];
  /** Pages that were there last time but are read only now: their sentences are on the sheet, and no news. */
  firstRead: { url: string; sentences: number }[];
  /** Pages of the last sheet that weren't reached this time. */
  notRead: string[];
}
export interface Sheet {
  id: string;
  name: string;
  made: string;
  minutes: number;
  requests: number;
  pagesRead: number;
  sentences: number;
  /** The time was up before the work was done. */
  cut: boolean;
  topics: ChosenTopics;
  byHand: ByHand[];
  nothing: Topic[];
  news?: News;
}
export interface Log {
  visits: Visit[];
  seen: string[];
}

export function pageFileName(url: string): string {
  const host = new URL(url).hostname.toLowerCase().replace(/[^a-z0-9.-]/g, "");
  return safeName(`${host}-${createHash("sha1").update(url).digest("hex").slice(0, 8)}.txt`);
}
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
export const pageFile = (p: FinderPage): string => `URL: ${p.url}\nFINAL: ${p.finalUrl ?? p.url}\nREAD: ${p.readOn}\nTITLE: ${oneLine(p.title)}\n\n${p.lines.join("\n")}\n`;
export function parsePageFile(text: string): FinderPage | undefined {
  const m = /^URL: (.*)\nFINAL: (.*)\nREAD: (\d{4}-\d\d-\d\d)\nTITLE: (.*)\n\n([\s\S]*)$/.exec(text.replace(/\r\n/g, "\n"));
  if (!m) return undefined;
  const [, url, finalUrl, readOn, title, body] = m as unknown as string[];
  return { url: url!, ...(finalUrl !== url ? { finalUrl: finalUrl! } : {}), readOn: readOn!, title: title!, lines: body!.split("\n").filter(Boolean) };
}
export function readPageFiles(dir: string): FinderPage[] {
  if (!existsSync(dir)) return [];
  const names = readdirSync(dir).filter((f) => f.endsWith(".txt")).sort();
  return names.map((f) => parsePageFile(readFileSync(join(dir, f), "utf8"))).filter((p) => p !== undefined);
}

export interface Saved {
  sheet?: Sheet;
  log?: Log;
  pages: FinderPage[];
}
export function campusStore(id: string, root: string = CAMPUS_OUT) {
  const dir = join(root, safeName(id));
  const json = <T>(name: string): T | undefined => (existsSync(join(dir, name)) ? (JSON.parse(readFileSync(join(dir, name), "utf8")) as T) : undefined);
  return {
    dir,
    load: (): Saved => ({ sheet: json<Sheet>("sheet.json"), log: json<Log>("crawl.json"), pages: readPageFiles(join(dir, "pages")) }),
    /** The pages of this run take the place of the last run's. */
    savePages(pages: FinderPage[], log: Log): void {
      const folder = join(dir, "pages");
      mkdirSync(folder, { recursive: true });
      const names = new Map(pages.map((p) => [pageFileName(p.url), pageFile(p)]));
      for (const [name, text] of names) writeFileSync(join(folder, name), text, "utf8");
      for (const old of readdirSync(folder)) if (old.endsWith(".txt") && !names.has(old)) rmSync(join(folder, old));
      writeFileSync(join(dir, "crawl.json"), toJson(log), "utf8");
    },
    saveSheet(sheet: Sheet, texts: Record<"sheet.md" | "sheet.html" | "news.md", string>): void {
      mkdirSync(dir, { recursive: true });
      for (const [name, text] of Object.entries({ ...texts, "sheet.json": toJson(sheet) })) writeFileSync(join(dir, name), text, "utf8");
    },
  };
}
