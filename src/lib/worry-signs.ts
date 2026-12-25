// Where the search on the worry index points when another page of the hub answers better than a worry does.
import type { Sign } from "./worry-search";

export interface WorrySign extends Sign {
  label: string;
  href: string;
}

export const WORRY_SIGNS: WorrySign[] = [
  {
    id: "passport",
    words: ["passport", "pasport", "paspot", "MyKad"],
    label: "A passport that is lost or has run out: Malaysian offices and papers",
    href: "/resources/malaysian-offices/",
  },
  {
    id: "visa",
    words: ["visa rejected", "visa refused", "visa denied", "visa stuck", "visa expired", "visa interview", "visa stamp", "renew visa", "221g", "administrative processing"],
    label: "Renewing a US visa in Kuala Lumpur: Travel & visas",
    href: "/resources/immigration/travel-and-visas/",
  },
  { id: "tax", words: ["tax", "taxes", "cukai", "8843", "1040", "W-2"], label: "US and Malaysian tax: Malaysian offices and papers", href: "/resources/malaysian-offices/" },
  { id: "work", words: ["CPT", "OPT", "H-1B", "internship", "part-time job", "campus job"], label: "Which work is allowed: Working on F-1", href: "/resources/immigration/working-on-f1/" },
  { id: "sponsor", words: ["JPA", "MARA", "PTPTN", "sponsor", "penaja", "biasiswa", "scholarship"], label: "What your sponsor wants: Money and sponsors", href: "/resources/sponsors/" },
];
