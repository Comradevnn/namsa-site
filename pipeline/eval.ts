// npm run eval:rules: the classifier against saved pages a person has labelled (HANDOFF §15).
// The bar: not one wrong "open" or "restricted". "Unclear" where a person says more is a miss, not a failure.
import { isoDay } from "../src/lib/dates";
import { extract } from "./extract";
import { fixtureHtml, readFixtures, type Fixture } from "./fixtures";

export interface EvalRow {
  id: string;
  expected: Fixture["expected"];
  got: Fixture["expected"];
  verdict: "right" | "cautious" | "wrong";
}

export function evaluate(root = "."): EvalRow[] {
  return readFixtures(root)
    .filter((f) => f.file.endsWith(".html"))
    .map((f) => {
      const x = extract(fixtureHtml(f, root), { today: isoDay(new Date()), kind: f.kind });
      const got = f.httpStatus >= 400 || x.jsShell ? "unclear" : x.f1.label;
      const firm = got === "open" || got === "restricted";
      return { id: f.id, expected: f.expected, got, verdict: got === f.expected ? "right" : firm ? "wrong" : "cautious" };
    });
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("pipeline/eval.ts")) {
  const rows = evaluate();
  console.table(rows);
  const wrong = rows.filter((r) => r.verdict === "wrong").length;
  console.log(`${rows.length} pages: ${rows.filter((r) => r.verdict === "right").length} right, ${rows.filter((r) => r.verdict === "cautious").length} cautious, ${wrong} wrong. Bar: 0 wrong.`);
  process.exit(wrong === 0 ? 0 : 1);
}
