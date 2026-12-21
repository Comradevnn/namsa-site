// Splits page lines into whole sentences (HANDOFF §7.3). A quote is always one of these units, unchanged.
const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });

// The segmenter breaks after "U.S." before a capital letter ("U.S. Citizens"), which would cut a rule in half.
const ABBREVIATION =
  /(?:\b(?:U|U\.\s?[SK](?:\.\s?A)?|E\.U|D\.C|[ap]\.m|e\.g|i\.e|Ph\.D|No|Dr|Mr|Ms|Mrs|Prof|St|vs|approx|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.)$/i;
/** ...unless the abbreviation closes its sentence and these words open the next: "in the U.S. The program lasts". */
const PLACE_OR_TIME = /\b(?:U\.\s?[SK](?:\.\s?A)?|E\.U|D\.C|[ap]\.m)\.$/i;
const OPENS_SENTENCE = /^(?:The|This|These|We|You|If|Please|However|There|It|They|International (?:students|applicants) (?:are|may|must|can|cannot|should|who|will))\b/;

export interface Unit {
  text: string;
  /** The line before this unit's line, for a heading such as "Application deadline" above a bare date. */
  previousLine?: string;
  /** The line that opened the list this unit is in ("Applicants must be:"), when it is close above. */
  intro?: string;
  /** For a short "Yes" or "No": the question or label it answers. */
  answers?: string;
}

const ANSWER = /^(?:yes|no)\b.{0,40}$/i;
/** A short heading that opens a list of rules, with or without a colon. */
const RULES_HEADING = /^(?:(?:program|student|applicant|general|basic|minimum|citizenship)\s+)?(?:eligibility|requirements?|qualifications?)(?:\s+(?:requirements?|criteria))?$/i;

/** How far below its opening line a list item can be. */
const LIST_REACH = 12;

export function sentences(line: string): string[] {
  const out: string[] = [];
  let open = false;
  for (const { segment } of segmenter.segment(line)) {
    if (open && !(OPENS_SENTENCE.test(segment) && PLACE_OR_TIME.test(out[out.length - 1]!.trimEnd()))) out[out.length - 1] += segment;
    else out.push(segment);
    open = ABBREVIATION.test(out[out.length - 1]!.trimEnd());
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

export function toUnits(lines: string[]): Unit[] {
  let intro: { line: string; at: number } | undefined;
  let last: string | undefined;
  return lines.flatMap((line, i) => {
    const previousLine = lines[i - 1];
    const context = {
      ...(previousLine !== undefined && { previousLine }),
      ...(intro && i - intro.at <= LIST_REACH && { intro: intro.line }),
    };
    if (line.endsWith(":") || RULES_HEADING.test(line)) intro = { line, at: i };
    return sentences(line).map((text) => {
      const answers = ANSWER.test(text) ? last : undefined;
      last = text;
      return { text, ...context, ...(answers !== undefined && { answers }) };
    });
  });
}
