// The campuses we have read (HANDOFF §6), one line each: everything that lists them is made from here. A fact that names one
// shows only on that campus's page and in the list of a student who picked it. Free of zod, so the browser can load it.
import type { FACT_STAGES } from "./schemas";
import { STATE_NAMES } from "./us-states";

interface CampusLine {
  name: string;
  state: string;
  /** The town, where the name alone doesn't say which campus is meant. */
  place?: string;
  /** What students call it, for the field on the way in and for the search. */
  also?: readonly string[];
  /** A community college: whoever studies there moves on to a university. */
  twoYear?: true;
}

/** By name. The key stands in the address and in front of the campus's facts: `ohio-state` has `ohio-state-grant.json`. */
export const CAMPUSES = {
  "arizona-state": { name: "Arizona State", state: "AZ", place: "Tempe", also: ["ASU"] },
  "boston-university": { name: "Boston University", state: "MA", place: "Boston", also: ["BU"] },
  brown: { name: "Brown", state: "RI", place: "Providence", also: ["Brown University"] },
  "byu-hawaii": { name: "BYU–Hawaii", state: "HI", place: "Laie", also: ["BYUH", "Brigham Young University"] },
  caltech: { name: "Caltech", state: "CA", place: "Pasadena", also: ["California Institute of Technology"] },
  "carnegie-mellon": { name: "Carnegie Mellon", state: "PA", place: "Pittsburgh", also: ["CMU"] },
  "central-oklahoma": { name: "Central Oklahoma", state: "OK", place: "Edmond", also: ["UCO", "University of Central Oklahoma"] },
  chicago: { name: "Chicago", state: "IL", place: "Hyde Park", also: ["University of Chicago", "UChicago"] },
  colorado: { name: "Colorado", state: "CO", place: "Boulder", also: ["CU Boulder", "CU"] },
  "colorado-mines": { name: "Colorado School of Mines", state: "CO", place: "Golden", also: ["Mines", "CSM"] },
  columbia: { name: "Columbia", state: "NY", place: "New York", also: ["Columbia University"] },
  connecticut: { name: "Connecticut", state: "CT", place: "Storrs", also: ["UConn", "University of Connecticut"] },
  cornell: { name: "Cornell", state: "NY", place: "Ithaca" },
  drexel: { name: "Drexel", state: "PA", place: "Philadelphia", also: ["Drexel University"] },
  foothill: { name: "Foothill College", state: "CA", place: "Los Altos Hills", twoYear: true },
  "fresno-state": { name: "Fresno State", state: "CA", also: ["California State University, Fresno", "CSU Fresno"] },
  georgetown: { name: "Georgetown", state: "DC", place: "Washington DC", also: ["GU", "Georgetown University"] },
  "georgia-tech": { name: "Georgia Tech", state: "GA", place: "Atlanta", also: ["GT", "Georgia Institute of Technology"] },
  "green-river": { name: "Green River College", state: "WA", place: "Auburn", also: ["GRC"], twoYear: true },
  harvard: { name: "Harvard", state: "MA" },
  illinois: { name: "Illinois", state: "IL", place: "Urbana-Champaign", also: ["UIUC", "U of I"] },
  indiana: { name: "Indiana", state: "IN", place: "Bloomington", also: ["IU"] },
  "iowa-state": { name: "Iowa State", state: "IA", place: "Ames", also: ["ISU"] },
  "johns-hopkins": { name: "Johns Hopkins", state: "MD", place: "Baltimore", also: ["JHU", "Hopkins"] },
  maryland: { name: "Maryland", state: "MD", place: "College Park", also: ["UMD", "University of Maryland", "UMCP"] },
  michigan: { name: "Michigan", state: "MI", place: "Ann Arbor", also: ["UMich", "U-M"] },
  "michigan-state": { name: "Michigan State", state: "MI", place: "East Lansing", also: ["MSU"] },
  minnesota: { name: "Minnesota", state: "MN", place: "Twin Cities", also: ["UMN", "Minneapolis", "St. Paul"] },
  "missouri-state": { name: "Missouri State", state: "MO", place: "Springfield", also: ["MSU", "MoState"] },
  mit: { name: "MIT", state: "MA", place: "Cambridge", also: ["Massachusetts Institute of Technology"] },
  northeastern: { name: "Northeastern", state: "MA", place: "Boston", also: ["NEU"] },
  northwestern: { name: "Northwestern", state: "IL", place: "Evanston", also: ["NU"] },
  nyu: { name: "NYU (New York University)", state: "NY", place: "New York" },
  "ohio-state": { name: "Ohio State", state: "OH", place: "Columbus", also: ["OSU"] },
  oklahoma: { name: "Oklahoma", state: "OK", place: "Norman", also: ["OU", "University of Oklahoma"] },
  oregon: { name: "Oregon", state: "OR", place: "Eugene", also: ["UO", "University of Oregon"] },
  "oregon-state": { name: "Oregon State", state: "OR", place: "Corvallis", also: ["OSU"] },
  penn: { name: "Penn (University of Pennsylvania)", state: "PA", also: ["UPenn", "Philadelphia"] },
  "penn-state": { name: "Penn State", state: "PA", also: ["PSU", "Pennsylvania State"] },
  pima: { name: "Pima Community College", state: "AZ", place: "Tucson", also: ["PCC"], twoYear: true },
  princeton: { name: "Princeton", state: "NJ", also: ["Princeton University"] },
  purdue: { name: "Purdue", state: "IN", place: "West Lafayette" },
  "purdue-indianapolis": { name: "Purdue in Indianapolis", state: "IN", also: ["Purdue Indianapolis", "Purdue Indy"] },
  rutgers: { name: "Rutgers", state: "NJ", place: "New Brunswick", also: ["Rutgers University"] },
  stanford: { name: "Stanford", state: "CA" },
  "texas-am": { name: "Texas A&M", state: "TX", place: "College Station", also: ["TAMU", "Texas A and M"] },
  tulsa: { name: "Tulsa", state: "OK", also: ["UTulsa", "TU", "University of Tulsa"] },
  "uc-berkeley": { name: "UC Berkeley", state: "CA", also: ["Cal", "UCB"] },
  "uc-davis": { name: "UC Davis", state: "CA", also: ["UCD"] },
  "uc-san-diego": { name: "UC San Diego", state: "CA", also: ["UCSD"] },
  ucla: { name: "UCLA", state: "CA", also: ["UC Los Angeles"] },
  usc: { name: "USC", state: "CA", place: "Los Angeles", also: ["Southern California", "SC"] },
  "ut-austin": { name: "UT Austin", state: "TX", also: ["University of Texas at Austin", "UT", "Texas"] },
  "ut-dallas": { name: "UT Dallas", state: "TX", place: "Richardson", also: ["University of Texas at Dallas", "UTD"] },
  "virginia-tech": { name: "Virginia Tech", state: "VA", place: "Blacksburg", also: ["VT", "Virginia Polytechnic Institute"] },
  washington: { name: "Washington", state: "WA", place: "Seattle", also: ["UW", "UDub"] },
  "western-michigan": { name: "Western Michigan", state: "MI", place: "Kalamazoo", also: ["WMU"] },
  "wichita-state": { name: "Wichita State", state: "KS", also: ["WSU"] },
  "wisconsin-madison": { name: "Wisconsin-Madison", state: "WI", also: ["UW-Madison", "UW"] },
  yale: { name: "Yale", state: "CT", place: "New Haven" },
} as const satisfies Record<string, CampusLine>;

export type Campus = keyof typeof CAMPUSES;
export const CAMPUS_IDS = Object.keys(CAMPUSES) as [Campus, ...Campus[]];

const line = (id: Campus): CampusLine => CAMPUSES[id];

/** The way in, with every campus by name. */
export const CAMPUS_INDEX = "/resources/campus/";
export const campusRoute = (id: Campus): string => `${CAMPUS_INDEX}${id}/`;

/** "Ohio State, Columbus": the title of its page. */
export const campusTitle = (id: Campus): string => [line(id).name, line(id).place].filter(Boolean).join(", ");
export const campusState = (id: Campus): string => STATE_NAMES[line(id).state]!;
export const campusAlso = (id: Campus): readonly string[] => line(id).also ?? [];
export const isTwoYear = (id: Campus): boolean => line(id).twoYear === true;

/** Whether somebody at this stage can study there: nobody at a community college is at UCLA. Without a stage, or just graduated, any will do. */
export function fitsStage(id: Campus, stage: (typeof FACT_STAGES)[number] | undefined): boolean {
  if (stage === "community_college") return isTwoYear(id);
  return stage === "university" || stage === "graduate" ? !isTwoYear(id) : stage !== "malaysia";
}

/**
 * Until December 2026 all campuses stood on one page: `#ohio-state`, and `#f-ohio-state-grant` for one card. Where such an
 * address leads now, seen from the way in, or undefined. The longest name wins, so `#f-penn-state-…` is never Penn's.
 */
export function movedTo(hash: string): string | undefined {
  const place = hash.replace(/^#/, "");
  const id = CAMPUS_IDS.filter((c) => place === c || place.startsWith(`f-${c}-`)).sort((a, b) => b.length - a.length)[0];
  return id && `${id}/${place === id ? "" : `#${place}`}`;
}

const words = (text: string): string[] => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
/** Words that nearly every university has in its name. */
const EVERYWHERE = new Set(["university", "univ", "uni", "college", "of", "the", "at", "in", "campus"]);

/** The campuses whose name, town, state or nickname begins with every word typed. Undefined when nothing was asked. */
export function findCampuses(typed: string): Campus[] | undefined {
  const asked = words(typed).filter((w) => !EVERYWHERE.has(w));
  if (asked.length === 0) return undefined;
  return CAMPUS_IDS.filter((id) => {
    const { name, place = "", state, also = [] } = line(id);
    const has = words([name, place, state, campusState(id), ...also, isTwoYear(id) ? "community" : ""].join(" "));
    return asked.every((w) => has.some((h) => h.startsWith(w)));
  });
}
