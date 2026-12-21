// Everything the pipeline can say about one program page, each fact with the sentence it came from.
import type { Program } from "../src/lib/schemas";
import { classifyF1, type F1Result } from "./classify";
import { extractDeadlines, type DeadlineResult } from "./dates";
import { collectEvidence, evidenceHash, type EvidenceUnit } from "./evidence";
import { extractMoney, type MoneyResult } from "./money";
import { normalise } from "./normalise";
import { extractStatus, type StatusResult } from "./status";

export interface Extraction {
  evidence: EvidenceUnit[];
  evidenceHash: string;
  jsShell: boolean;
  f1: F1Result;
  dates: DeadlineResult;
  money: MoneyResult;
  status: StatusResult;
}

export function extract(html: string, options: { today: string; kind?: Program["kind"] }): Extraction {
  const page = normalise(html);
  const evidence = collectEvidence(page.lines);
  const on = (topic: EvidenceUnit["topics"][number]) => evidence.filter((u) => u.topics.includes(topic));
  return {
    evidence,
    evidenceHash: evidenceHash(evidence),
    jsShell: page.jsShell,
    f1: classifyF1(on("eligibility"), options.kind),
    dates: extractDeadlines(evidence, { today: options.today, pageText: `${page.title}\n${page.text}` }),
    money: extractMoney(on("money")),
    status: extractStatus(on("status"), options.today),
  };
}
