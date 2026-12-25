// The messages a student can copy from a worry page. A blank is written in square brackets: "[your name]". Free of the DOM
// and of zod, so the schema, the page and the browser share it.

export interface WorryMessage {
  to: string;
  subject?: string | undefined;
  text: string;
}

const BLANK = /\[([^[\]\n]+)\]/;
const STREET = /\b\d+\s+(?:[A-Z][\w.]*\s+){1,3}(?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Lane|Ln|Boulevard|Blvd)\b/;

export type MessagePart = { kind: "text"; text: string } | { kind: "blank"; blank: string };

/** The text cut at its blanks, in order; joined again with `shownBlank`, nothing is lost. */
export const splitBlanks = (text: string): MessagePart[] =>
  text.split(new RegExp(BLANK, "g")).flatMap((piece, i): MessagePart[] => {
    if (i % 2 === 1) return [{ kind: "blank", blank: piece }];
    return piece === "" ? [] : [{ kind: "text", text: piece }];
  });

/** Every blank once, in the order a reader meets them, the subject first. */
export const blanksOf = ({ subject = "", text }: Pick<WorryMessage, "subject" | "text">): string[] => [
  ...new Set([subject, text].flatMap(splitBlanks).flatMap((p) => (p.kind === "blank" ? [p.blank] : []))),
];

/** What stands in a blank's place: the words typed for it, or the blank itself while there are none. */
export const shownBlank = (blank: string, typed = ""): string => typed.trim() || `[${blank}]`;

/** Why a message can't stand on a page, or nothing. */
export function messageProblems({ to, subject, text }: WorryMessage): string[] {
  const all = [to, subject ?? "", text];
  const outside = [subject ?? "", text].map((t) => t.replace(new RegExp(BLANK, "g"), ""));
  return [
    ...(blanksOf({ subject, text }).length === 0 ? ['needs at least one blank, written as "[your name]"'] : []),
    ...(outside.some((t) => /[[\]]/.test(t)) ? ["has a square bracket that belongs to no blank"] : []),
    ...(all.some((t) => /\S@\S/.test(t)) ? ["names an email address: make it a blank"] : []),
    ...(all.some((t) => STREET.test(t)) ? ["names a street address: make it a blank"] : []),
    ...(all.some((t) => /\+?\d(?:[\s().-]{0,2}\d){6,}/.test(t)) ? ["names a phone number: make it a blank"] : []),
  ];
}
