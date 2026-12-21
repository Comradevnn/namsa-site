// The weekly digest (HANDOFF §10): approved changes and the next deadlines as short plain text that a
// volunteer can paste into a WhatsApp group. Only published items ever appear in it.
import { addDays, formatDate, isoDay } from "../src/lib/dates";
import { F1_TEXT } from "../src/lib/f1-text";
import { selectPolicies } from "../src/lib/policy";
import { selectPublished, upcomingDeadlines } from "../src/lib/program-directory";
import { absoluteUrl } from "../src/lib/site-url";
import { pageRoute, programRoute, selectUpdates } from "../src/lib/updates";
import type { ChecksFile } from "../src/lib/schemas";
import type { Repo } from "./files";

export const DIGEST_DAYS = 21;

/** "2026-W52", the ISO week the day falls in. */
export function isoWeek(day: string): string {
  const d = new Date(`${isoDay(day)}T00:00:00Z`);
  const thursday = new Date(d.getTime() + (3 - ((d.getUTCDay() + 6) % 7)) * 86_400_000);
  const firstDay = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  const week = 1 + Math.floor((thursday.getTime() - firstDay) / (7 * 86_400_000));
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** The digest text, or nothing when no approved change or deadline is there to report. */
export function weeklyDigest(repo: Pick<Repo, "programs" | "policies" | "sources" | "updates" | "guides">, today: string, checks: ChecksFile = {}): string | undefined {
  // A page that has changed, or that can't be read, is left out: a pasted message can't carry the site's warning.
  const programs = selectPublished(repo.programs, checks).filter((p) => p.check.kind !== "pending" && p.check.kind !== "unreachable");
  const updates = selectUpdates(repo.updates, {
    programs: new Set(programs.map((p) => p.program.slug)),
    policies: new Set(selectPolicies(repo.policies, repo.sources, {}).map((p) => p.item.slug)),
    pages: new Map(repo.guides.map((g) => [g.slug, pageRoute(`immigration/${g.slug}.md`, g.slug)])),
  }).filter((u) => u.entry.date > addDays(today, -7) && u.entry.date <= isoDay(today));
  const deadlines = upcomingDeadlines(programs, today, DIGEST_DAYS);
  if (updates.length === 0 && deadlines.length === 0) return undefined;

  return [
    `NAMSA Resource Hub, week of ${formatDate(today)}`,
    ...(updates.length === 0 ? [] : ["", "What changed:", ...updates.map((u) => `- ${u.entry.summary} ${absoluteUrl(u.route)}`)]),
    ...(deadlines.length === 0
      ? []
      : [
          "",
          `Deadlines in the next ${DIGEST_DAYS} days:`,
          ...deadlines.map((d) => `- ${formatDate(d.date)}: ${d.program.name}, ${d.label.toLowerCase()} (${F1_TEXT[d.program.f1.label]}). ${absoluteUrl(programRoute(d.program.slug))}`),
        ]),
    "",
    "Always confirm on the official page. For anything about your status, ask your DSO.",
    "",
  ].join("\n");
}
