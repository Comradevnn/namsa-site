// Splits page lines into whole sentences (HANDOFF §7.3). A quote is always one of these units, unchanged.
const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });

// The segmenter breaks after "U.S." before a capital letter ("U.S. Citizens"), which would cut a rule in half.
const ABBREVIATION =
  /(?:\b(?:U\.\s?S(?:\.\s?A)?|[ap]\.m|e\.g|i\.e|Ph\.D|No|Dr|Mr|Ms|Mrs|Prof|St|vs|approx|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.)$/i;

export interface Unit {
  text: string;
  /** The line before this unit's line, for a heading such as "Application deadline" above a bare date. */
  previousLine?: string;
  /** The line that opened the list this unit is in ("Applicants must be:"), when it is close above. */
  intro?: string;
}

/** How far below its opening line a list item can be. */
const LIST_REACH = 12;

export function sentences(line: string): string[] {
  const out: string[] = [];
  let open = false;
  for (const { segment } of segmenter.segment(line)) {
    if (open) out[out.length - 1] += segment;
    else out.push(segment);
    open = ABBREVIATION.test(segment.trimEnd());
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

export function toUnits(lines: string[]): Unit[] {
  let intro: { line: string; at: number } | undefined;
  return lines.flatMap((line, i) => {
    const previousLine = lines[i - 1];
    const context = {
      ...(previousLine !== undefined && { previousLine }),
      ...(intro && i - intro.at <= LIST_REACH && { intro: intro.line }),
    };
    if (line.endsWith(":")) intro = { line, at: i };
    return sentences(line).map((text) => ({ text, ...context }));
  });
}
