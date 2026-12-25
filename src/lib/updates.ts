// Which change-log entries may render, and where each one points (HANDOFF §6, §8). An entry about a
// program or policy item that isn't published is dropped, so the log never reveals a draft.
import type { UpdateEntry } from "./schemas";

export interface VisibleUpdate {
  entry: UpdateEntry;
  /** Root-relative hub route of the thing that changed (run it through `withBase` or `absoluteUrl`). */
  route: string;
}

/** What the log may point at. */
export interface UpdateTargets {
  /** Slugs of programs that pass the display rule. */
  programs: ReadonlySet<string>;
  /** Slugs of published policy items. */
  policies: ReadonlySet<string>;
  /** Content page slug → its route. */
  pages: ReadonlyMap<string, string>;
}

export function programRoute(slug: string): string {
  const s = encodeURIComponent(slug);
  return `/resources/programs/?p=${s}#p-${s}`;
}

/** The route of a page in `src/content/pages`, from its path inside that folder and its slug. */
export function pageRoute(pathInPages: string, slug: string): string {
  const p = pathInPages.replaceAll("\\", "/");
  if (p === "root.md") return "/";
  if (p === "home.md") return "/resources/";
  if (p === "immigration/index.md") return "/resources/immigration/";
  // The topic pages sit right under the hub: "topics" is only their folder.
  if (p.startsWith("topics/")) return `/resources/${slug}/`;
  const folder = p.includes("/") ? `${p.slice(0, p.lastIndexOf("/"))}/` : "";
  return `/resources/${folder}${slug}/`;
}

function routeOf(entry: UpdateEntry, targets: UpdateTargets): string | undefined {
  switch (entry.entityType) {
    case "program":
      return targets.programs.has(entry.entitySlug) ? programRoute(entry.entitySlug) : undefined;
    case "policy":
      return targets.policies.has(entry.entitySlug)
        ? `/resources/immigration/#policy-${encodeURIComponent(entry.entitySlug)}`
        : undefined;
    case "page":
      return targets.pages.get(entry.entitySlug);
  }
}

/** The entries that may render, newest first (ties keep a stable order by summary). */
export function selectUpdates(entries: UpdateEntry[], targets: UpdateTargets): VisibleUpdate[] {
  return entries
    .flatMap((entry) => {
      const route = routeOf(entry, targets);
      return route === undefined ? [] : [{ entry, route }];
    })
    .sort((a, b) => b.entry.date.localeCompare(a.entry.date) || a.entry.summary.localeCompare(b.entry.summary, "en"));
}
