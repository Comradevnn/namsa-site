// What the bot proposes for one program (HANDOFF §7.5). It only ever proposes: the result goes into a pull
// request, and merging that is the volunteer's approval. A fact a volunteer approved is kept while its
// quote is still on the page and the page still says the same; anything else is proposed with its own quote.
import { formatDate, isoDay } from "../src/lib/dates";
import { F1_TEXT } from "../src/lib/f1-text";
import { programSchema, type Program, type UpdateEntry } from "../src/lib/schemas";
import type { Extraction } from "./extract";
import { cleanLine } from "./normalise";

export type ProposalFlag =
  | Extraction["f1"]["flags"][number]
  | Extraction["dates"]["flags"][number]
  | Extraction["money"]["flags"][number]
  | Extraction["status"]["flags"][number]
  | "disagrees_with_research"
  | "eligibility_not_stated"
  | "label_changed"
  | "deadlines_removed";

export interface FieldChange {
  field: string;
  before: string;
  after: string;
}
export interface Proposal {
  slug: string;
  before: Program;
  after: Program;
  changes: FieldChange[];
  /** Sentences the proposed facts rest on. */
  quotes: { fact: string; quote: string }[];
  flags: ProposalFlag[];
  /** True when this proposal would put a draft on the site for the first time. */
  publishes: boolean;
  update?: UpdateEntry;
}

const deadlineText = (list: Program["deadlines"]) =>
  list.map((d) => `${d.label}: ${d.date ? formatDate(d.date) : d.rolling ? "rolling" : `${d.rawText} (year not stated)`}`).join("; ") || "none";

/** True when every word of a stored quote is still on the page. */
function stillOnPage(quote: string, pageText: string): boolean {
  return pageText.includes(cleanLine(quote));
}

/**
 * A draft may be proposed for publishing only when the page states the rule outright, or the label agrees
 * with NAMSA's own research (HANDOFF §7.5, first run). Stricter than the spec: a label that research
 * disagrees with, or that hangs on a condition, stays a draft for a person to decide.
 */
export function mayPublish(program: Pick<Program, "seedMeta">, f1: Extraction["f1"]): boolean {
  if (f1.label === "unclear" || f1.flags.includes("conditional")) return false;
  const expected = program.seedMeta?.expectedF1;
  return expected ? f1.label === expected : f1.strong;
}

export function propose(program: Program, x: Extraction, page: { url: string; text: string; today: string }): Proposal | null {
  if (program.status === "archived" || x.jsShell || x.evidenceHash === program.approvedEvidenceHash) return null;
  const pageText = cleanLine(page.text);
  const today = isoDay(page.today);
  const flags = new Set<ProposalFlag>([...x.f1.flags, ...x.dates.flags, ...x.money.flags, ...x.status.flags]);

  const old = program.f1;
  const keepF1 = old.label === x.f1.label && old.quote !== undefined && stillOnPage(old.quote, pageText);
  const f1: Program["f1"] = keepF1
    ? old
    : { label: x.f1.label, ...(x.f1.label !== "unclear" && x.f1.quote !== undefined ? { quote: x.f1.quote } : {}), sourceUrl: page.url };
  if (x.f1.label === "unclear") flags.add("eligibility_not_stated");
  if (program.status === "published" && old.label !== f1.label) flags.add("label_changed");
  const expected = program.seedMeta?.expectedF1;
  if (expected && expected !== f1.label) flags.add("disagrees_with_research");

  const days = (list: Program["deadlines"]) => list.map((d) => d.date ?? (d.rolling ? "rolling" : "undated")).sort().join();
  const keepDeadlines =
    program.deadlines.length > 0 &&
    days(program.deadlines) === days(x.dates.deadlines) &&
    program.deadlines.every((d) => stillOnPage(d.quote, pageText));
  const deadlines = keepDeadlines ? program.deadlines : x.dates.deadlines;
  if (program.deadlines.length > 0 && deadlines.length === 0) flags.add("deadlines_removed");

  const money = (field: "cost" | "stipend") => {
    const current = program[field];
    return current && stillOnPage(current.quote, pageText) ? current : x.money[field];
  };
  const cost = money("cost");
  const stipend = money("stipend");

  const keepStatus =
    program.applicationStatusQuote !== undefined &&
    stillOnPage(program.applicationStatusQuote, pageText) &&
    (x.status.status === program.applicationStatus || x.status.status === "unknown");
  const publishes = program.status === "draft" && mayPublish(program, x.f1);
  const after = programSchema.parse({
    ...program,
    cost,
    stipend,
    deadlines,
    applicationStatus: keepStatus ? program.applicationStatus : x.status.status,
    applicationStatusQuote: keepStatus ? program.applicationStatusQuote : x.status.quote,
    f1,
    status: publishes ? "published" : program.status,
    verifiedAt: today,
    approvedEvidenceHash: x.evidenceHash,
  });

  const changes: FieldChange[] = [];
  const compare = (field: string, before: string, next: string) => {
    if (before !== next) changes.push({ field, before, after: next });
  };
  compare("Status", program.status, after.status);
  compare("F-1 label", F1_TEXT[old.label], F1_TEXT[after.f1.label]);
  compare("Deadlines", deadlineText(program.deadlines), deadlineText(after.deadlines));
  compare("Applications", program.applicationStatus, after.applicationStatus);
  compare("Cost", program.cost?.text ?? "none", after.cost?.text ?? "none");
  compare("Stipend", program.stipend?.text ?? "none", after.stipend?.text ?? "none");

  const quotes = [
    ...(after.f1.quote ? [{ fact: `F-1 label: ${F1_TEXT[after.f1.label]}`, quote: after.f1.quote }] : []),
    ...x.f1.matches.filter((m) => m.quote !== after.f1.quote).slice(0, 4).map((m) => ({ fact: "Also says", quote: m.quote })),
    ...after.deadlines.map((d) => ({ fact: d.date ? `${d.label}: ${formatDate(d.date)}` : d.label, quote: d.quote })),
    ...(after.applicationStatusQuote ? [{ fact: `Applications: ${after.applicationStatus}`, quote: after.applicationStatusQuote }] : []),
    ...(after.cost ? [{ fact: `Cost: ${after.cost.text}`, quote: after.cost.quote }] : []),
    ...(after.stipend ? [{ fact: `Stipend: ${after.stipend.text}`, quote: after.stipend.quote }] : []),
  ];

  const summary = updateSummary(program, after, publishes);
  return {
    slug: program.slug,
    before: program,
    after,
    changes,
    quotes,
    flags: [...flags],
    publishes,
    ...(after.status === "published" && summary !== undefined
      ? { update: { date: today, entityType: "program", entitySlug: program.slug, summary, sourceUrl: page.url } }
      : {}),
  };
}

/** One plain sentence for the public change log, or nothing when no visible fact changed. The reviewer edits it. */
export function updateSummary(before: Program, after: Program, isNew: boolean): string | undefined {
  if (isNew) return `${after.name} is now listed.`;
  const parts: string[] = [];
  if (before.f1.label !== after.f1.label) parts.push(`its F-1 label is now "${F1_TEXT[after.f1.label]}"`);
  const had = new Set(before.deadlines.map((d) => d.date));
  const next = after.deadlines.filter((d) => d.date !== null && !had.has(d.date));
  if (next.length > 0) parts.push(`new date: ${next.map((d) => `${d.label.toLowerCase()} ${formatDate(d.date!)}`).join(", ")}`);
  if (before.applicationStatus !== after.applicationStatus && after.applicationStatus !== "unknown") {
    parts.push(`applications are ${after.applicationStatus === "opens_soon" ? "opening soon" : after.applicationStatus}`);
  }
  return parts.length === 0 ? undefined : `${after.name}: ${parts.join("; ")}.`;
}
