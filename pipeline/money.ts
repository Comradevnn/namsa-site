// Cost and stipend from a page's own sentences (HANDOFF §7.4): a dollar amount counts only when a word
// such as "stipend" or "tuition" stands within 60 characters of it.
import type { Program } from "../src/lib/schemas";

type Money = NonNullable<Program["cost"]>;
export interface MoneyResult {
  cost?: Money;
  stipend?: Money;
  flags: "multiple_amounts"[];
}

const AMOUNT =
  /(?:US\s?\$|USD\s?\$?|\$)\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{2})?(?:\s?USD)?(?:\s*(?:per|\/|a|an|each)\s*(?:week|month|semester|quarter|year|unit|credit(?: hour)?|day|hour)\b)?/gi;
const NEAR = 60;
const PAID_TO_STUDENT = /\b(?:stipends?|awards?|allowance|honorarium)\b/gi;
const PAID_BY_STUDENT = /\b(?:tuition|fees?|costs?)\b/gi;

function distance(unit: string, words: RegExp, start: number, end: number): number {
  let best = Infinity;
  for (const m of unit.matchAll(words)) best = Math.min(best, m.index >= end ? m.index - end : Math.max(0, start - (m.index + m[0].length)));
  return best;
}

export function extractMoney(units: { text: string }[]): MoneyResult {
  const found: Record<"cost" | "stipend", Money[]> = { cost: [], stipend: [] };
  for (const { text } of units) {
    for (const m of text.matchAll(AMOUNT)) {
      const end = m.index + m[0].length;
      const toStudent = distance(text, PAID_TO_STUDENT, m.index, end);
      const byStudent = distance(text, PAID_BY_STUDENT, m.index, end);
      if (Math.min(toStudent, byStudent) > NEAR) continue;
      found[toStudent <= byStudent ? "stipend" : "cost"].push({
        text: m[0].trim(),
        amount: Number(`${m[1]!.replaceAll(",", "")}${m[2] ?? ""}`),
        currency: "USD",
        quote: text,
      });
    }
  }
  const distinct = (list: Money[]) => new Set(list.map((x) => x.text)).size;
  return {
    ...(found.cost[0] && { cost: found.cost[0] }),
    ...(found.stipend[0] && { stipend: found.stipend[0] }),
    flags: distinct(found.cost) > 1 || distinct(found.stipend) > 1 ? ["multiple_amounts"] : [],
  };
}
