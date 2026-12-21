// Calendar feeds (HANDOFF §10). Pure: it turns published programs into RFC 5545 text.
// Program text comes from crawled pages, so every value is escaped and stripped of control
// characters before it reaches a line of the calendar.
//
// A static build has no memory of the last feed, so SEQUENCE is the number of whole days from
// 2026-01-01 to the program's `verifiedAt` (never below 0): it rises each time a volunteer approves
// a change. DTSTAMP is `verifiedAt` at 00:00:00Z, so the same data always gives the same bytes.
import { addDays, daysBetween, isoDay } from "./dates";
import { F1_TEXT } from "./f1-text";
import type { PublishedProgram } from "./program-directory";

const UID_DOMAIN = "namsa-resource-hub";
const SEQUENCE_EPOCH = "2026-01-01";
const LINE_OCTETS = 75;

/** A TEXT value (RFC 5545 §3.3.11): control characters removed, then \ ; , and newline escaped. */
export function escapeText(value: string): string {
  return (
    value
      .replace(/\r\n?|[\u2028\u2029]/g, "\n")
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/\n/g, "\\n")
  );
}

/** A URI value is not TEXT-escaped, so it must simply hold no spaces or control characters. */
function cleanUri(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000- \u007F-\u009F\u2028\u2029]/g, "");
}

/** Folds a content line at 75 octets, never inside a UTF-8 character. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let part = "";
  let size = 0;
  for (const char of line) {
    const octets = encoder.encode(char).length;
    if (size + octets > LINE_OCTETS) {
      parts.push(part);
      part = " "; // a continuation line starts with one space, which counts towards its 75
      size = 1;
    }
    part += char;
    size += octets;
  }
  parts.push(part);
  return parts.join("\r\n");
}

function labelSlug(label: string): string {
  const slug = label
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "deadline";
}

/**
 * One UID per deadline, in file order. Undated deadlines are counted too, so a UID does not move
 * when an earlier deadline with the same label gets its date.
 */
export function deadlineUids(slug: string, deadlines: { label: string }[]): string[] {
  const used = new Set<string>();
  return deadlines.map(({ label }) => {
    const base = labelSlug(label);
    let key = base;
    for (let n = 2; used.has(key); n++) key = `${base}-${n}`;
    used.add(key);
    return `${slug}-${key}@${UID_DOMAIN}`;
  });
}

const compact = (isoDate: string) => isoDate.replaceAll("-", "");

function events({ program, check }: PublishedProgram): { sort: string; lines: string[] }[] {
  const uids = deadlineUids(program.slug, program.deadlines);
  const verified = program.verifiedAt ?? SEQUENCE_EPOCH;
  return program.deadlines.flatMap((deadline, i) => {
    if (deadline.date === null) return [];
    const date = isoDay(deadline.date);
    const uid = escapeText(uids[i]!);
    // A subscriber sees only the title at first, so a limit is said there (HANDOFF §2.7).
    const limit = program.f1.label === "restricted" ? ` (${F1_TEXT.restricted})` : "";
    const description = [
      program.org,
      `F-1 students: ${F1_TEXT[program.f1.label]}`,
      `Source: ${program.f1.sourceUrl ?? program.officialUrl}`,
      `Official page: ${program.officialUrl}`,
      check.text,
      "Confirm the date on the official page before you rely on it.",
    ];
    return [
      {
        sort: `${date} ${uid}`,
        lines: [
          "BEGIN:VEVENT",
          `UID:${uid}`,
          `DTSTAMP:${compact(isoDay(verified))}T000000Z`,
          `SEQUENCE:${Math.max(0, daysBetween(SEQUENCE_EPOCH, verified))}`,
          `DTSTART;VALUE=DATE:${compact(date)}`,
          `DTEND;VALUE=DATE:${compact(addDays(date, 1))}`,
          "TRANSP:TRANSPARENT",
          `SUMMARY:${escapeText(`${program.name}: ${deadline.label}${limit}`)}`,
          `DESCRIPTION:${escapeText(description.join("\n"))}`,
          `URL:${cleanUri(program.officialUrl)}`,
          "END:VEVENT",
        ],
      },
    ];
  });
}

/**
 * A whole calendar. `name` is what the feed is called, e.g. "Summer Programs". Pass only published
 * programs (`loadLive().programs`). Every dated deadline becomes an all-day event, past ones too.
 */
export function buildCalendar(name: string, programs: PublishedProgram[]): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NAMSA//NAMSA Resource Hub//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(`NAMSA deadlines: ${name}`)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
    "X-PUBLISHED-TTL:PT12H",
    ...programs
      .flatMap(events)
      .sort((a, b) => (a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0))
      .flatMap((e) => e.lines),
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** The response every calendar endpoint returns. */
export function calendarResponse(body: string): Response {
  return new Response(body, { headers: { "Content-Type": "text/calendar; charset=utf-8" } });
}
