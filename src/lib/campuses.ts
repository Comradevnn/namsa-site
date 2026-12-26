// The campuses we have read (HANDOFF §6). A fact that names one shows only for that campus: in its section of
// /resources/campus/ and in the list of a student who picked it. Free of zod, so the browser can load it.

export const CAMPUS_IDS = ["arizona-state", "harvard", "iowa-state", "ohio-state", "penn-state", "purdue", "uc-berkeley", "uc-san-diego", "ucla", "wisconsin-madison"] as const;
export type Campus = (typeof CAMPUS_IDS)[number];

export const CAMPUSES: Readonly<Record<Campus, { name: string; state: string }>> = {
  "arizona-state": { name: "Arizona State", state: "AZ" },
  harvard: { name: "Harvard", state: "MA" },
  "iowa-state": { name: "Iowa State", state: "IA" },
  "ohio-state": { name: "Ohio State", state: "OH" },
  "penn-state": { name: "Penn State", state: "PA" },
  purdue: { name: "Purdue", state: "IN" },
  "uc-berkeley": { name: "UC Berkeley", state: "CA" },
  "uc-san-diego": { name: "UC San Diego", state: "CA" },
  ucla: { name: "UCLA", state: "CA" },
  "wisconsin-madison": { name: "Wisconsin-Madison", state: "WI" },
};
