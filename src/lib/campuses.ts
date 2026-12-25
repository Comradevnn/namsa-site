// The campuses we have read (HANDOFF §6). A fact that names one shows only for that campus: in its section of
// /resources/campus/ and in the list of a student who picked it. Free of zod, so the browser can load it.

export const CAMPUS_IDS = ["harvard", "iowa-state", "ohio-state", "purdue", "uc-berkeley", "ucla"] as const;
export type Campus = (typeof CAMPUS_IDS)[number];

export const CAMPUSES: Readonly<Record<Campus, { name: string; state: string }>> = {
  harvard: { name: "Harvard", state: "MA" },
  "iowa-state": { name: "Iowa State", state: "IA" },
  "ohio-state": { name: "Ohio State", state: "OH" },
  purdue: { name: "Purdue", state: "IN" },
  "uc-berkeley": { name: "UC Berkeley", state: "CA" },
  ucla: { name: "UCLA", state: "CA" },
};

/** The campuses we have read in a state: the only places where the counsellor asks for one. */
export const campusesIn = (state: string | undefined): Campus[] => CAMPUS_IDS.filter((id) => CAMPUSES[id].state === state);
