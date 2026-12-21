import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import rehypeBaseLinks from "./rehype-base-links";
import rehypeCallouts from "./rehype-callouts";
import rehypeHeadingIds from "./rehype-heading-ids";
import rehypeKeepCodes from "./keep-codes";
import rehypeTables from "./rehype-tables";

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
  const processor = await createMarkdownProcessor({
    rehypePlugins: [[rehypeBaseLinks, { base }], rehypeTables, rehypeCallouts, rehypeHeadingIds, rehypeKeepCodes],
  });
  const { code } = await processor.render(markdown);
  return code;
}
