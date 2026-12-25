// What the finder passes from one step to the next: the crawl hands over pages as plain text, and the facts
// step proposes sentences from them. Nothing here is ever shown before a volunteer approves it.

export type Lang = "en" | "ms";

/** A page as the crawl keeps it: its own text, line by line, never its HTML. */
export interface FinderPage {
  url: string;
  finalUrl?: string;
  /** The day it was read, YYYY-MM-DD. */
  readOn: string;
  title: string;
  lines: string[];
}

export type FactKind = "who" | "gives" | "asks" | "date";

/** Who a sentence says may apply. The first three are a yes; "closed" is a no; anything unsettled is "unclear". */
export type WhoLabel = "malaysians" | "international" | "f1" | "closed" | "unclear";

export interface FoundFact {
  kind: FactKind;
  /** Only for kind "who". */
  label?: WhoLabel;
  /** A whole sentence or line of the page, unchanged. */
  quote: string;
  before?: string;
  after?: string;
  url: string;
  readOn: string;
  lang: Lang;
  /**
   * For an "unclear" sentence that welcomes people like our reader by itself: what keeps it from being a yes, either the
   * page's own doubtful sentence or a remark of ours. Worth a person's look, and never a claim.
   */
  leans?: { but: string; quoted: boolean };
  /** For a yes: the limits the same page sets (year, age, grade, Bumiputera status), each word for word. */
  conditions?: string[];
  /** For a date: the day, when the page gives a full one. */
  date?: string | null;
  rolling?: boolean;
}
