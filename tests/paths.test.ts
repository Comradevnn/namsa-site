import { describe, expect, it } from "vitest";
import { prefixBase } from "../src/lib/paths";

describe.each(["/namsa-site/", "/namsa-site", "/"])("prefixBase with base %s", (base) => {
  const pre = base.replace(/\/+$/, "");
  it("prefixes root-relative paths once", () => {
    expect(prefixBase(base, "/resources/x/")).toBe(`${pre}/resources/x/`);
    expect(prefixBase(base, `${pre}/resources/x/`)).toBe(`${pre}/resources/x/`);
    expect(prefixBase(base, "/resources/x/?a=1#h")).toBe(`${pre}/resources/x/?a=1#h`);
    expect(prefixBase(base, "/resources/x/").includes("//")).toBe(false);
  });
  it("leaves other hrefs alone", () => {
    for (const h of [
      "https://a.org/x",
      "//cdn.org/x",
      "mailto:a@b.org",
      "tel:+1202",
      "webcal://a.org/f.ics",
      "#top",
      "rel/path/",
      "../up/",
    ]) {
      expect(prefixBase(base, h)).toBe(h);
    }
  });
});
