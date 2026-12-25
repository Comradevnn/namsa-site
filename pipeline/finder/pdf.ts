// The text of a PDF, by the free `pdftotext` program when this computer has it. The file is untrusted: it is
// written under a fixed name in a temporary folder of its own, and the program runs without a shell.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanLine } from "../normalise";

const TIMEOUT_MS = 30_000;
const MAX_TEXT = 3_000_000;

function run(command: string, args: string[], cwd: string): Promise<{ missing: boolean; failed: boolean }> {
  return new Promise((resolve) => {
    execFile(command, args, { cwd, timeout: TIMEOUT_MS, windowsHide: true }, (error) => {
      resolve({ missing: error?.code === "ENOENT", failed: error !== null });
    });
  });
}

/** A line that carries on in lower case belongs to the line before it. */
export function pdfLines(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\n(?=[ \t]*\p{Ll})/gu, " ")
    .split(/[\n\f]/)
    .map(cleanLine)
    .filter(Boolean);
}

export type PdfReader = (bytes: Uint8Array) => Promise<string[] | undefined>;

/** Undefined when the program isn't installed. The reader gives undefined for a file it can't read. */
export async function pdfReader(command = "pdftotext"): Promise<PdfReader | undefined> {
  const inFolder = async <T>(work: (dir: string) => Promise<T>): Promise<T> => {
    const dir = await mkdtemp(join(tmpdir(), "finder-pdf-"));
    try {
      return await work(dir);
    } finally {
      await rm(dir, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined);
    }
  };
  if ((await inFolder((dir) => run(command, ["-v"], dir))).missing) return undefined;
  return (bytes) =>
    inFolder(async (dir) => {
      await writeFile(join(dir, "in.pdf"), bytes);
      const { failed } = await run(command, ["-enc", "UTF-8", "in.pdf", "out.txt"], dir);
      if (failed) return undefined;
      const text = await readFile(join(dir, "out.txt"), "utf8").catch(() => "");
      const lines = pdfLines(text.slice(0, MAX_TEXT));
      return lines.length > 0 ? lines : undefined; // a scan has no text
    });
}
