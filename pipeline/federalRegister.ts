// The Federal Register watcher (HANDOFF §7.6): keyless API queries, and drafts a reviewer must finish.
// Titles and abstracts are untrusted text. Nothing here publishes anything.
import { z } from "zod";
import type { PolicyItem } from "../src/lib/schemas";
import type { FetchOutcome } from "./fetch";
import { cleanLine } from "./normalise";
import { sentences } from "./sentences";

const API = "https://www.federalregister.gov/api/v1/documents.json";
const FIELDS = ["document_number", "title", "type", "abstract", "html_url", "publication_date", "effective_on", "docket_ids", "agencies"];
const MAX_PAGES = 10;

export interface FrParams {
  agencies: string[];
  terms: string[];
}

export function buildQueries(params: FrParams, since: string): string[] {
  return params.terms.map((term) => {
    const q = new URLSearchParams();
    q.set("conditions[term]", /\s/.test(term) ? `"${term}"` : term);
    for (const agency of params.agencies) q.append("conditions[agencies][]", agency);
    q.set("conditions[publication_date][gte]", since);
    q.set("per_page", "100");
    q.set("order", "newest");
    for (const field of FIELDS) q.append("fields[]", field);
    return `${API}?${q.toString()}`;
  });
}

const documentSchema = z.object({
  // Becomes a file name (the draft's slug), so nothing but letters, digits and hyphens.
  document_number: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,40}$/),
  title: z.string().transform(cleanLine).pipe(z.string().min(1)),
  type: z.string(),
  abstract: z.string().nullish(),
  html_url: z.url({ protocol: /^https$/ }),
  publication_date: z.iso.date(),
  effective_on: z.iso.date().nullish(),
  docket_ids: z.array(z.string()).nullish(),
  agencies: z.array(z.object({ name: z.string().nullish(), slug: z.string().nullish() })).nullish(),
});
export type FrDocument = z.infer<typeof documentSchema>;

// The API leaves "results" out when nothing matches.
export const frResponseSchema = z
  .object({ count: z.number().optional(), results: z.array(z.unknown()).optional(), next_page_url: z.string().nullish() })
  .refine((r) => r.count !== undefined || r.results !== undefined, "Not a document list");

/** `invalid` counts the responses and documents that didn't have the expected shape. */
export function collectDocuments(responses: unknown[], seen: Iterable<string>): { documents: FrDocument[]; invalid: number } {
  const skip = new Set(seen);
  const documents: FrDocument[] = [];
  let invalid = 0;
  for (const response of responses) {
    const list = frResponseSchema.safeParse(response);
    if (!list.success) {
      invalid++;
      continue;
    }
    for (const item of list.data.results ?? []) {
      const doc = documentSchema.safeParse(item);
      if (!doc.success) invalid++;
      else if (!skip.has(doc.data.document_number)) {
        skip.add(doc.data.document_number);
        documents.push(doc.data);
      }
    }
  }
  return { documents, invalid };
}

const RELEVANT = /\bstudents?\b|\bF-?1\b|practical training|\bSEVIS\b|exchange visitors?|duration of status|\bH-?1B\b|\bnon-?immigrants?\b/i;
const ROUTINE = /agency information collection activities/i;

export function filterRelevant(documents: FrDocument[]): { relevant: FrDocument[]; routine: FrDocument[] } {
  const relevant: FrDocument[] = [];
  const routine: FrDocument[] = [];
  for (const doc of documents) {
    const text = cleanLine(`${doc.title} ${doc.abstract ?? ""}`).replace(/[\u2010-\u2015]/g, "-");
    if (!RELEVANT.test(text)) continue;
    (ROUTINE.test(doc.title) ? routine : relevant).push(doc);
  }
  return { relevant, routine };
}

type Json = (url: string) => Promise<{ outcome: FetchOutcome; httpStatus?: number; data?: unknown }>;

/**
 * Runs every query. Add `seen` to seenFrDocuments. If there are `failures`, or `incomplete` is true,
 * keep the old `since` date so the next run looks again.
 */
export async function fetchDocuments(json: Json, params: FrParams, since: string, seenBefore: Iterable<string>) {
  const responses: unknown[] = [];
  const failures: { url: string; outcome: FetchOutcome; httpStatus?: number }[] = [];
  let incomplete = false;
  for (const query of buildQueries(params, since)) {
    let url: string | undefined = query;
    for (let page = 0; url; page++) {
      if (page === MAX_PAGES) {
        incomplete = true;
        break;
      }
      const { outcome, httpStatus, data } = await json(url);
      if (outcome !== "ok") {
        failures.push(httpStatus === undefined ? { url, outcome } : { url, outcome, httpStatus });
        break;
      }
      responses.push(data);
      const next = frResponseSchema.safeParse(data).data?.next_page_url;
      url = next?.startsWith("https://www.federalregister.gov/api/v1/") ? next : undefined;
    }
  }
  const { documents, invalid } = collectDocuments(responses, seenBefore);
  return { ...filterRelevant(documents), seen: documents.map((d) => d.document_number), failures, invalid, incomplete };
}

export function statusFor(doc: Pick<FrDocument, "type" | "effective_on">, today: string): PolicyItem["status"] {
  if (doc.type === "Proposed Rule") return "proposed";
  if (doc.type === "Rule" && doc.effective_on) return doc.effective_on <= today ? "in_effect" : "final_not_yet_effective";
  return "unclear";
}

function wholeSentences(text: string, max: number): string {
  let out = "";
  for (const sentence of sentences(text)) {
    const next = out ? `${out} ${sentence}` : sentence;
    if (next.length > max) break;
    out = next;
  }
  return out;
}

const TYPE_LABEL: Record<string, string> = { Rule: "Final rule", "Proposed Rule": "Proposed rule", Notice: "Notice", "Presidential Document": "Presidential document" };
const typeLabel = (type: string) => TYPE_LABEL[type] ?? "Document";

export function toTimelineRow(doc: FrDocument): PolicyItem["timeline"][number] {
  return { date: doc.publication_date, event: `${typeLabel(doc.type)} published in the Federal Register: ${doc.title}`, sourceUrl: doc.html_url };
}

const DOCKET = /\b[A-Z]{2,}(?:[-_][A-Z]+)*-\d{4}-\d{4}\b/g;
const docketsOf = (doc: FrDocument) => [...new Set((doc.docket_ids ?? []).flatMap((id) => id.match(DOCKET) ?? []))];

export function toDraftPolicy(doc: FrDocument, today: string): PolicyItem {
  const abstract = cleanLine(doc.abstract ?? "");
  const summary = wholeSentences(abstract, 700) || "No abstract short enough to copy: a reviewer writes this.";
  const dockets = docketsOf(doc);
  const timeline: PolicyItem["timeline"] = [{ date: doc.publication_date, event: `${typeLabel(doc.type)} published in the Federal Register.`, sourceUrl: doc.html_url }];
  if (doc.effective_on) timeline.push({ date: doc.effective_on, event: "Effective date given in the Federal Register.", sourceUrl: doc.html_url });
  return {
    slug: `fr-${doc.document_number.toLowerCase()}`,
    title: doc.title,
    status: statusFor(doc, today),
    summary,
    whoItAffects: "Not summarised yet: a reviewer writes this.",
    whatToDo: "Ask your DSO how this affects you.",
    timeline,
    officialSources: [{ label: `Federal Register: ${doc.title} (document ${doc.document_number})`, url: doc.html_url }],
    trackers: [],
    published: false,
    needsVerification: true,
    verificationNotes: [
      "rewrite_plain_language: the summary is copied from the Federal Register abstract.",
      `Document ${doc.document_number}.`,
      ...(dockets.length ? [`Docket ${dockets.join(", ")}.`] : []),
    ].join(" "),
  };
}

const STOPWORDS = new Set("a an and as at by for from in of on or the to with certain rule rules final proposed notice".split(" "));
const words = (title: string) => new Set((title.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? []).filter((w) => !STOPWORDS.has(w)));

function similarity(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  const shared = [...x].filter((w) => y.has(w)).length;
  const all = x.size + y.size - shared;
  return all === 0 ? 0 : shared / all;
}

/** The id as a token of its own; a docket may be followed by a document suffix such as "-0001". */
const mentions = (text: string, id: string) => new RegExp(`(?<![a-z0-9-])${id}(?![a-z0-9])`, "i").test(text);

export function matchExisting(doc: FrDocument, items: PolicyItem[]): PolicyItem | undefined {
  const ids = [doc.document_number, ...docketsOf(doc)];
  const byId = items.find((item) => {
    const text = [
      ...item.officialSources.map((s) => `${s.label} ${s.url}`),
      ...item.trackers.map((s) => s.url),
      ...item.timeline.map((t) => `${t.event} ${t.sourceUrl ?? ""}`),
      item.verificationNotes ?? "",
    ].join("\n");
    return ids.some((id) => mentions(text, id));
  });
  if (byId) return byId;
  const best = items.map((item) => ({ item, score: similarity(doc.title, item.title) })).sort((a, b) => b.score - a.score)[0];
  return best && best.score >= 0.6 ? best.item : undefined;
}
