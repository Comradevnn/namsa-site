import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { splitFacts } from "./fact-sections";
import rehypeBaseLinks from "./rehype-base-links";
import rehypeCallouts from "./rehype-callouts";
import rehypeHeadingIds from "./rehype-heading-ids";
import rehypeKeepCodes from "./keep-codes";
import rehypePhones from "./rehype-phones";
import rehypeStripComments from "./rehype-strip-comments";
import rehypeTables from "./rehype-tables";
import type { Fact } from "./schemas";

export interface MarkdownSection {
  heading: string;
  id: string;
  markdown: string;
}

export interface SplitBody {
  intro: string;
  sections: MarkdownSection[];
}

/** A URL-safe id from a heading: "Your visa status comes first" -> "your-visa-status-comes-first". */
export function slugifyHeading(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Split a page body into its intro and its `## ` sections. The leading `# ` line is dropped and
 * HTML comments (editor notes in the content files) are removed so they can never show as text.
 */
export function splitSections(body: string): SplitBody {
  const text = body.replace(/<!--[\s\S]*?-->/g, "").replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  const introLines: string[] = [];
  const sections: { heading: string; lines: string[] }[] = [];
  let inFence = false;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const h2 = !inFence ? /^##\s+(.+?)\s*#*\s*$/.exec(line) : null;
    if (h2) {
      sections.push({ heading: h2[1]!, lines: [] });
      continue;
    }
    if (!inFence && sections.length === 0 && /^#\s+/.test(line)) continue;
    (sections.length ? sections[sections.length - 1]!.lines : introLines).push(line);
  }
  return {
    intro: introLines.join("\n").trim(),
    sections: sections.map((s) => ({
      heading: s.heading,
      id: slugifyHeading(s.heading),
      markdown: s.lines.join("\n").trim(),
    })),
  };
}

/** Render a Markdown fragment to HTML: base path on root-relative links, and `> [!NOTE]`-style callouts. */
export async function renderMarkdown(
  markdown: string,
  base: string = import.meta.env.BASE_URL ?? "/",
): Promise<string> {
  return (await (await processorFor(base)).render(markdown)).code;
}

/** The same plugins as `astro.config.ts`, and phone links in tables. */
const processorFor = (base: string) =>
  createMarkdownProcessor({
    rehypePlugins: [[rehypeBaseLinks, { base }], rehypeTables, rehypeCallouts, rehypeHeadingIds, rehypeStripComments, rehypePhones, rehypeKeepCodes],
  });

export type RenderedPart = { kind: "html"; html: string } | { kind: "facts"; facts: Fact[] };

export interface RenderedBody {
  parts: RenderedPart[];
  /** Every heading on the page, for "On this page". */
  headings: { depth: number; slug: string; text: string }[];
}

/** A page body with its fact lists (see `splitFacts`). `facts` holds the published facts. */
export async function renderBody(body: string, page: string, facts: Fact[], base: string = import.meta.env.BASE_URL ?? "/"): Promise<RenderedBody> {
  const bySlug = new Map(facts.map((f) => [f.slug, f]));
  const processor = await processorFor(base);
  const out: RenderedBody = { parts: [], headings: [] };
  for (const part of splitFacts(body, page, new Set(bySlug.keys()))) {
    if (part.kind === "facts") {
      out.parts.push({ kind: "facts", facts: part.slugs.map((s) => bySlug.get(s)!) });
      continue;
    }
    const { code, metadata } = await processor.render(part.markdown);
    out.parts.push({ kind: "html", html: code });
    out.headings.push(...metadata.headings);
  }
  // Each part is rendered alone, so two equal headings would get the same id.
  const ids = out.headings.map((h) => h.slug);
  const twice = ids.find((id, i) => ids.indexOf(id) !== i);
  if (twice !== undefined) throw new Error(`${page}: two headings share the id "${twice}"`);
  return out;
}
