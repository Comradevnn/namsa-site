import { z } from "zod";

export const PILLARS = [
  "cc_adtp_transfer",
  "university_transfer",
  "summer",
  "study_abroad",
  "exchange",
  "research",
] as const;
export const PROGRAM_KINDS = ["program", "program_family", "scholarship", "deadline_page"] as const;
export const APPLICATION_STATUSES = ["open", "closed", "opens_soon", "unknown"] as const;
export const F1_LABELS = ["open", "restricted", "check_with_program", "unclear"] as const;
export const PROGRAM_STATUSES = ["draft", "published", "archived"] as const;
export const POLICY_STATUSES = [
  "proposed",
  "final_not_yet_effective",
  "in_effect",
  "paused_by_court",
  "vacated",
  "not_being_enforced",
  "enacted_not_collected",
  "withdrawn",
  "unclear",
] as const;
export const UPDATE_ENTITY_TYPES = ["program", "policy", "page"] as const;
export const SOURCE_KINDS = ["federal_register_query", "policy_page", "guide_source"] as const;
export const FETCHERS = ["fetch", "browser"] as const;
export const MANUAL_CHECK_REASONS = ["blocked", "robots", "js"] as const;
export const RUN_STREAMS = ["programs", "policy", "links"] as const;

const isoDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected a date as YYYY-MM-DD")
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s), "Not a real calendar date");

/** YAML dates arrive as Date objects; strings must be YYYY-MM-DD. Output is a Date. */
const yamlDate = z.union([
  z.date().refine((d) => !Number.isNaN(d.getTime()), "Invalid date"),
  isoDateString.transform((s) => new Date(`${s}T00:00:00Z`)),
]);

/** These become links, so only web addresses pass (never `javascript:` or `data:`). */
const url = z.url({ protocol: /^https?$/ });
const labelledLink = z.strictObject({ label: z.string().min(1), url });

export const pageSchema = z.strictObject({
  slug: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  hook: z.string().optional(),
  order: z.number().int().optional(),
  pillar: z.enum(PILLARS).optional(),
  lastVerified: yamlDate,
  updated: yamlDate.optional(),
  reviewEveryDays: z.number().int().positive(),
  contact: z.string().optional(),
  sources: z.array(labelledLink),
  verify: z.array(z.string()).default([]),
  placeholder: z.string().optional(),
});
export type PageData = z.infer<typeof pageSchema>;

const moneySchema = z.strictObject({
  text: z.string().min(1),
  amount: z.number().optional(),
  currency: z.string().optional(),
  quote: z.string().min(1),
});

const deadlineSchema = z.strictObject({
  label: z.string().min(1),
  date: isoDateString.nullable(),
  rolling: z.boolean(),
  rawText: z.string(),
  quote: z.string(),
});

const seedMetaSchema = z.strictObject({
  expectedF1: z.string().nullable().optional(),
  researchNotes: z.string().nullable().optional(),
  researchQuote: z.string().nullable().optional(),
  findHint: z.string().nullable().optional(),
});

export const programSchema = z
  .strictObject({
    slug: z.string().min(1),
    name: z.string().min(1),
    org: z.string().min(1),
    pillar: z.enum(PILLARS),
    kind: z.enum(PROGRAM_KINDS),
    officialUrl: url,
    summary: z.string().max(280),
    location: z.string().optional(),
    format: z.string().optional(),
    ccFriendly: z.boolean().optional(),
    paid: z.boolean().optional(),
    offCampus: z.boolean().optional(),
    cost: moneySchema.optional(),
    stipend: moneySchema.optional(),
    deadlines: z.array(deadlineSchema),
    applicationStatus: z.enum(APPLICATION_STATUSES),
    applicationStatusQuote: z.string().optional(),
    f1: z.strictObject({
      label: z.enum(F1_LABELS),
      quote: z.string().min(1).optional(),
      sourceUrl: url.optional(),
      note: z.string().optional(),
    }),
    status: z.enum(PROGRAM_STATUSES),
    verifiedAt: isoDateString.optional(),
    approvedEvidenceHash: z.string().min(1).optional(),
    tags: z.array(z.string()),
    seedMeta: seedMetaSchema.optional(),
  })
  .superRefine((p, ctx) => {
    if (p.f1.label !== "unclear") {
      if (!p.f1.quote) ctx.addIssue({ code: "custom", path: ["f1", "quote"], message: `f1.quote is required when f1.label is "${p.f1.label}"` });
      if (!p.f1.sourceUrl) ctx.addIssue({ code: "custom", path: ["f1", "sourceUrl"], message: `f1.sourceUrl is required when f1.label is "${p.f1.label}"` });
    }
    if (p.status === "published") {
      if (!p.verifiedAt) ctx.addIssue({ code: "custom", path: ["verifiedAt"], message: "verifiedAt is required when status is published" });
      if (!p.approvedEvidenceHash) ctx.addIssue({ code: "custom", path: ["approvedEvidenceHash"], message: "approvedEvidenceHash is required when status is published" });
    }
  });
export type Program = z.infer<typeof programSchema>;

export const policySchema = z
  .strictObject({
    slug: z.string().min(1),
    title: z.string().min(1),
    status: z.enum(POLICY_STATUSES),
    summary: z.string().max(700),
    whoItAffects: z.string(),
    whatToDo: z.string(),
    timeline: z.array(z.strictObject({ date: isoDateString, event: z.string().min(1), sourceUrl: url.nullable() })),
    officialSources: z.array(labelledLink),
    trackers: z.array(labelledLink),
    published: z.boolean(),
    verifiedAt: isoDateString.optional(),
    needsVerification: z.boolean(),
    verificationNotes: z.string().optional(),
  })
  .superRefine((p, ctx) => {
    if (p.published && !p.verifiedAt) ctx.addIssue({ code: "custom", path: ["verifiedAt"], message: "verifiedAt is required when published is true" });
    // HANDOFF §6: "whatToDo" always routes to the DSO. Enforced for anything published.
    if (p.published && !/\bDSO\b/.test(p.whatToDo)) ctx.addIssue({ code: "custom", path: ["whatToDo"], message: "whatToDo must send students to their DSO when published is true" });
    if (p.published && p.needsVerification) ctx.addIssue({ code: "custom", path: ["needsVerification"], message: "needsVerification must be false when published is true" });
    // HANDOFF §2.2: every policy item shows its source link.
    if (p.published && p.officialSources.length === 0) ctx.addIssue({ code: "custom", path: ["officialSources"], message: "an official source is required when published is true" });
  });
export type PolicyItem = z.infer<typeof policySchema>;

export const updateSchema = z.strictObject({
  date: isoDateString,
  entityType: z.enum(UPDATE_ENTITY_TYPES),
  entitySlug: z.string().min(1),
  summary: z.string().min(1),
  sourceUrl: url,
});
export type UpdateEntry = z.infer<typeof updateSchema>;

export const linkCategorySchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  links: z.array(
    z.strictObject({
      label: z.string().min(1),
      url,
      org: z.string().min(1),
      official: z.boolean(),
      note: z.string().optional(),
    }),
  ),
});
export type LinkCategory = z.infer<typeof linkCategorySchema>;

export const sourceSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.enum(SOURCE_KINDS),
  label: z.string().min(1),
  url,
  cadence: z.string().min(1),
  relatesTo: z.array(z.string()),
  params: z.record(z.string(), z.unknown()).optional(),
});
export type WatchedSource = z.infer<typeof sourceSchema>;

export const checkStateSchema = z.strictObject({
  url,
  finalUrl: url.optional(),
  fetcher: z.enum(FETCHERS),
  lastFetchedAt: z.string().min(1),
  lastOkAt: z.string().min(1).optional(),
  httpStatus: z.number().int().optional(),
  latestEvidenceHash: z.string().optional(),
  pendingSince: z.string().optional(),
  consecutiveFailures: z.number().int().nonnegative(),
  needsManualCheck: z.enum(MANUAL_CHECK_REASONS).nullable().optional(),
  seenFrDocuments: z.array(z.string()).optional(),
});
export type CheckState = z.infer<typeof checkStateSchema>;

export const checksFileSchema = z.record(
  z.string().regex(/^(program|policy|guide):[^\s:]+$/, "Key must be program:<slug>, policy:<id> or guide:<id>"),
  checkStateSchema,
);
export type ChecksFile = z.infer<typeof checksFileSchema>;

/** What a volunteer last approved for a watched policy or guide source (`data/reviewed/`, changed only through a pull request). */
export const reviewedSourceSchema = z.strictObject({
  url,
  evidenceHash: z.string().min(1),
  reviewedAt: isoDateString,
  units: z.array(z.string()),
});
export type ReviewedSource = z.infer<typeof reviewedSourceSchema>;

export const runSummarySchema = z.strictObject({
  startedAt: z.string().min(1),
  finishedAt: z.string().min(1).optional(),
  stream: z.enum(RUN_STREAMS),
  fetched: z.number().int().nonnegative(),
  changed: z.number().int().nonnegative(),
  failures: z.number().int().nonnegative(),
  manualChecks: z.number().int().nonnegative(),
});
export type RunSummary = z.infer<typeof runSummarySchema>;

export const runsFileSchema = z.array(runSummarySchema).max(20);
