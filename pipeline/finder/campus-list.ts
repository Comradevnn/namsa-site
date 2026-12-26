// The universities the campus finder may read (data/finder/campuses.json): one line each, with the front pages of a few
// offices. The finder stays inside a campus's own domains.
import { existsSync, readFileSync } from "node:fs";
import { z } from "zod";
import { safeUrl } from "../fetch";

export const CAMPUSES_FILE = "data/finder/campuses.json";
export const OFFICES = ["international", "housing", "dining", "admissions", "aid", "students", "registrar", "graduate", "health"] as const;
export type Office = (typeof OFFICES)[number];

const domainSchema = z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, "Not a domain, such as example.edu");

/** Whether an address lies on one of the campus's own domains, or a host under them. */
export function insideCampus(address: string, campus: { domain: string; also?: string[] }): boolean {
  const url = safeUrl(address);
  if (!url || url.port || url.username || url.password) return false;
  const host = url.hostname.toLowerCase().replace(/\.+$/, "");
  return [campus.domain, ...(campus.also ?? [])].some((d) => host === d || host.endsWith(`.${d}`));
}

export const campusSchema = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/), // also a folder name
    name: z.string().min(2),
    domain: domainSchema,
    /** Other domains of the same university. */
    also: z.array(domainSchema).optional(),
    offices: z.partialRecord(z.enum(OFFICES), z.string()),
  })
  .refine((c) => Object.keys(c.offices).length > 0, "Give at least one office's front page")
  .refine((c) => Object.values(c.offices).every((u) => insideCampus(u, c)), "An office lies outside `domain` and `also`");
export const campusesSchema = z.array(campusSchema).refine((all) => new Set(all.map((c) => c.id)).size === all.length, "Two campuses share an id");
export type Campus = z.infer<typeof campusSchema>;

export function readCampuses(file = CAMPUSES_FILE): Campus[] {
  return existsSync(file) ? campusesSchema.parse(JSON.parse(readFileSync(file, "utf8"))) : [];
}

export const EXAMPLE_LINE = '{"id": "example", "name": "Example University", "domain": "example.edu", "offices": {"international": "https://international.example.edu/"}}';

/** The campuses asked for, or what to say when there are none or one isn't on the list. */
export function pickCampuses(ids: string[], all: Campus[]): { campuses: Campus[] } | { problem: string } {
  const unknown = ids.filter((id) => !all.some((c) => c.id === id));
  if (ids.length > 0 && unknown.length === 0) return { campuses: [...new Set(ids)].map((id) => all.find((c) => c.id === id)!) };
  return {
    problem: [
      unknown.length > 0 ? `Not on the list: ${unknown.join(", ")}` : "Which campus? Give one id or more.",
      `On the list: ${all.map((c) => c.id).join(", ") || "none yet"}`,
      `A new one is a line in ${CAMPUSES_FILE}, like this:`,
      `  ${EXAMPLE_LINE}`,
      `Offices: ${OFFICES.join(", ")}.`,
    ].join("\n"),
  };
}
