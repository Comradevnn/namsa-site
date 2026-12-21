import { describe, expect, it, vi } from "vitest";
import { assistEnabled, readAnswer, suggestions, type AssistItem } from "../pipeline/assist";

const PAGE = ["Applicants must be enrolled full time.", "International students are welcome to apply."];
const item: AssistItem = { name: "Example Program", label: "unclear", sentences: PAGE };
const reply = (content: string, status = 200) => vi.fn<typeof fetch>(() => Promise.resolve(new Response(JSON.stringify({ message: { content } }), { status })));

describe("assistEnabled", () => {
  it("is off by default, outside a dry run and in CI", () => {
    expect(assistEnabled("none", true, {})).toBe(false);
    expect(assistEnabled("ollama", false, {})).toBe(false);
    expect(assistEnabled("ollama", true, { CI: "true" })).toBe(false);
    expect(assistEnabled("ollama", true, { GITHUB_ACTIONS: "true" })).toBe(false);
    expect(assistEnabled("ollama", true, {})).toBe(true);
  });
});

describe("readAnswer", () => {
  it("takes a label and quotes the page's own sentence", () => {
    expect(readAnswer('{"label":"open","sentence":2}', PAGE)).toEqual({ label: "open", sentence: PAGE[1] });
  });

  it("refuses a firm label without a real sentence, an unknown label and anything that isn't JSON", () => {
    for (const bad of ['{"label":"open","sentence":0}', '{"label":"open","sentence":9}', '{"label":"open","sentence":"2"}', '{"label":"yes","sentence":1}', "Open!", "null"])
      expect(readAnswer(bad, PAGE)).toBeUndefined();
  });

  it("accepts unclear without a sentence", () => {
    expect(readAnswer('{"label":"unclear","sentence":0}', PAGE)).toEqual({ label: "unclear" });
  });
});

describe("suggestions", () => {
  it("asks the model on this computer and marks the answer as unverified", async () => {
    const f = reply('{"label":"open","sentence":2}');
    const text = (await suggestions([item], { model: "test-model", fetch: f })).join("\n");
    expect(String(f.mock.calls[0]![0])).toBe("http://127.0.0.1:11434/api/chat");
    expect(text).toContain("Suggestion (local model, unverified)");
    expect(text).toContain("the rules say `unclear`, the model suggests `open`");
    expect(text).toContain(`> ${PAGE[1]}`);
  });

  it("never sends anything to another computer", async () => {
    const f = reply("{}");
    for (const host of ["https://api.example.com", "http://192.168.1.5:11434", "http://127.0.0.1.example.com"])
      await expect(suggestions([item], { model: "m", host, fetch: f })).rejects.toThrow("this computer");
    expect(f).not.toHaveBeenCalled();
  });

  it("says so in one line when the model isn't running, and stops asking", async () => {
    const f = vi.fn<typeof fetch>(() => Promise.reject(new Error("connect ECONNREFUSED")));
    const text = (await suggestions([item, { ...item, name: "Second" }], { model: "m", fetch: f })).join("\n");
    expect(text).toContain("Stopped at **Example Program**");
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("has nothing to say when no page gave a sentence to read", async () => {
    expect(await suggestions([{ ...item, sentences: [] }], { model: "m", fetch: reply("{}") })).toEqual([]);
  });
});
