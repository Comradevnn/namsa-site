// Turns a fetched page into plain lines of text (HANDOFF §7.2): the page's own content only, with block
// boundaries kept as line breaks, so quotes can be taken word for word. Nothing here is ever rendered.
import { load, type CheerioAPI } from "cheerio";
import type { AnyNode, Element } from "domhandler";

const DROP = "script, style, noscript, template, nav, header, footer, aside, form, iframe, svg, [role=navigation], [role=banner], [role=contentinfo]";
const NOISE = /cookie|consent|newsletter|gdpr|onetrust/i;
const BLOCK = new Set(
  "address article blockquote caption dd details div dl dt fieldset figcaption figure h1 h2 h3 h4 h5 h6 hr li main ol p pre section summary table tbody tfoot thead tr ul".split(" "),
);
const CELL = new Set(["td", "th"]);

/** A page with less text than this is treated as a JavaScript shell (HANDOFF §7.2). */
export const MIN_TEXT = 400;

// A <br> may break a line in the middle of a sentence. It joins when the next line carries on in lower case or
// the line before can't end there; otherwise it is a line break like any other.
const BR = "\ue000";
const BR_BEFORE_LOWER = /\s*\ue000\s*(?=\p{Ll})/gu;
const BR_AFTER_OPEN_WORD = /(?<=(?:,|\b(?:not|no|an?|the|of|to|for|from|and|or|nor|be|by|in|on|with|are|is|only|except|excluding))\s*)\ue000/gi;

export function cleanLine(s: string): string {
  return s.normalize("NFKC").replace(/[\u200b-\u200d\ufeff\u00ad]/g, "").replace(/\s+/g, " ").trim();
}

function linesOf($: CheerioAPI, root: AnyNode): string[] {
  let buf = "";
  const visit = (node: AnyNode): void => {
    if (node.type === "text") {
      buf += node.data.replace(/\s+/g, " ");
      return;
    }
    if (node.type !== "tag") return;
    if (node.name === "br") {
      buf += BR;
      return;
    }
    const block = BLOCK.has(node.name);
    if (block) buf += "\n";
    else if (CELL.has(node.name)) buf += " ";
    for (const child of node.children) visit(child);
    if (block) buf += "\n";
    else if (CELL.has(node.name)) buf += " ";
  };
  visit(root);
  return buf.replace(BR_BEFORE_LOWER, " ").replace(BR_AFTER_OPEN_WORD, " ").replaceAll(BR, "\n").split("\n").map(cleanLine).filter(Boolean);
}

export interface NormalisedPage {
  title: string;
  lines: string[];
  /** The lines joined by line breaks. */
  text: string;
  /** True when the page has almost no text of its own, so it needs a browser (or a person). */
  jsShell: boolean;
}

export function normalise(html: string): NormalisedPage {
  const $ = load(html);
  const title = cleanLine($("title").first().text());
  const emptyRoot = $("#root, #app, #__next, app-root").toArray().some((el) => $(el).text().trim() === "");
  $(DROP).remove();
  $("[id], [class]").each((_, el) => {
    if (["html", "body", "main", "article"].includes((el as Element).name)) return;
    if (NOISE.test(`${$(el).attr("id") ?? ""} ${$(el).attr("class") ?? ""}`)) $(el).remove();
  });
  // Prefer <main>, then <article>, then <body>; an empty wrapper doesn't win over a page with content.
  let lines: string[] = [];
  for (const selector of ["main, [role=main]", "article", "body"]) {
    const found = $(selector).first().get(0);
    if (!found) continue;
    lines = linesOf($, found);
    if (lines.join(" ").length >= MIN_TEXT) break;
  }
  const text = lines.join("\n");
  return { title, lines, text, jsShell: text.length < MIN_TEXT || (emptyRoot && text.length < MIN_TEXT * 2) };
}
