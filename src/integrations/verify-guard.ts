import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { AstroIntegration } from "astro";

export interface VerifyTodo {
  file: string;
  line: number;
  text: string;
}

const MARKER = "TODO(verify";

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(md|mdx)$/i.test(name)) out.push(full);
  }
}

/** Finds every inline TODO(verify marker in .md/.mdx files under dir. */
export function findVerifyTodos(dir: string): VerifyTodo[] {
  const files: string[] = [];
  try {
    walk(dir, files);
  } catch {
    return [];
  }
  const hits: VerifyTodo[] = [];
  for (const file of files.sort()) {
    readFileSync(file, "utf8")
      .split(/\r?\n/)
      .forEach((text, i) => {
        if (text.includes(MARKER)) hits.push({ file, line: i + 1, text: text.trim() });
      });
  }
  return hits;
}

export function formatVerifyTodos(hits: VerifyTodo[]): string {
  return [
    `Build blocked: ${hits.length} unresolved ${MARKER}: ...) marker(s) in src/content/pages.`,
    ...hits.map((h) => `  ${h.file}:${h.line}  ${h.text}`),
  ].join("\n");
}

export default function verifyGuard(): AstroIntegration {
  return {
    name: "verify-guard",
    hooks: {
      "astro:config:setup": ({ command }) => {
        if (command !== "build") return;
        const hits = findVerifyTodos("src/content/pages");
        if (hits.length > 0) throw new Error(formatVerifyTodos(hits));
      },
    },
  };
}
