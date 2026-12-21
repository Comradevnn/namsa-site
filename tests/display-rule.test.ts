import { describe, expect, it } from "vitest";
import { checkKey, policyCheck, programCheck, sourceCheckKey } from "../src/lib/display-rule";
import type { CheckState } from "../src/lib/schemas";

const published = { officialUrl: "https://example.org/program", status: "published" as const, approvedEvidenceHash: "sha256:aaa", verifiedAt: "2026-11-02" };

function state(over: Partial<CheckState> = {}): CheckState {
  return {
    url: "https://example.org/program",
    fetcher: "fetch",
    lastFetchedAt: "2026-12-20T06:00:00Z",
    lastOkAt: "2026-12-20T06:00:00Z",
    latestEvidenceHash: "sha256:aaa",
    consecutiveFailures: 0,
    ...over,
  };
}

describe("programCheck: never rendered unless published", () => {
  for (const status of ["draft", "archived"] as const) {
    it(`${status} → null`, () => {
      expect(programCheck({ ...published, status }, state())).toBeNull();
    });
  }
});

describe("programCheck: the display rule", () => {
  it("a matching hash with no successful check on record never reads as checked", () => {
    const { lastOkAt: _never, ...failed } = state({ consecutiveFailures: 1, httpStatus: 503 });
    expect(programCheck(published, failed)!.text).toBe("Reviewed 2 Nov 2026. Not checked automatically yet.");
    void _never;
  });

  it("evidence matches the approved hash → Checked <lastOkAt>", () => {
    const v = programCheck(published, state())!;
    expect(v.kind).toBe("checked");
    expect(v.text).toBe("Checked 20 Dec 2026");
    expect(v.dateIso).toBe("2026-12-20");
    expect(v.useOfficialPage).toBe(false);
  });

  it("ignores what was seen at another address", () => {
    const moved = { ...published, officialUrl: "https://example.org/moved" };
    expect(programCheck(moved, state())!.kind).toBe("not_checked_yet");
  });

  it("evidence differs → changed on <pendingSince>, update pending, check the official page", () => {
    const v = programCheck(published, state({ latestEvidenceHash: "sha256:bbb", pendingSince: "2026-12-14T06:00:00Z" }))!;
    expect(v.kind).toBe("pending");
    expect(v.text).toBe("This page changed on 14 Dec 2026. Update pending review; check the official page.");
    expect(v.useOfficialPage).toBe(true);
  });

  it("evidence differs with no pendingSince → dated by the fetch that saw it", () => {
    const v = programCheck(published, state({ latestEvidenceHash: "sha256:bbb", lastFetchedAt: "2026-12-19T06:00:00Z" }))!;
    expect(v.text).toBe("This page changed on 19 Dec 2026. Update pending review; check the official page.");
  });

  it("three failures in a row → couldn't check since the last good fetch, even if the hash still matches", () => {
    const v = programCheck(published, state({ consecutiveFailures: 3, lastOkAt: "2026-11-30T06:00:00Z" }))!;
    expect(v.kind).toBe("unreachable");
    expect(v.text).toBe("Couldn't check automatically since 30 Nov 2026. Use the official page.");
    expect(v.useOfficialPage).toBe(true);
  });

  it("two failures in a row still count as checked", () => {
    expect(programCheck(published, state({ consecutiveFailures: 2 }))!.kind).toBe("checked");
  });

  for (const reason of ["blocked", "robots", "js"] as const) {
    it(`needsManualCheck "${reason}" → couldn't check`, () => {
      expect(programCheck(published, state({ needsManualCheck: reason }))!.kind).toBe("unreachable");
    });
  }

  it("needsManualCheck null is not a warning", () => {
    expect(programCheck(published, state({ needsManualCheck: null }))!.kind).toBe("checked");
  });

  it("a changed page outranks a failing fetch", () => {
    const v = programCheck(published, state({ latestEvidenceHash: "sha256:bbb", pendingSince: "2026-12-01", consecutiveFailures: 5 }))!;
    expect(v.kind).toBe("pending");
  });

  it("failing and never fetched OK → dated by the volunteer review", () => {
    const s = state({ consecutiveFailures: 4 });
    delete s.lastOkAt;
    delete s.latestEvidenceHash;
    const v = programCheck(published, s)!;
    expect(v.text).toBe("Couldn't check automatically since 2 Nov 2026. Use the official page.");
  });

  it("no machine state yet → only the volunteer review date, never 'Checked'", () => {
    const v = programCheck(published, undefined)!;
    expect(v.kind).toBe("not_checked_yet");
    expect(v.text).toBe("Reviewed 2 Nov 2026. Not checked automatically yet.");
    expect(v.text).not.toMatch(/^Checked/);
  });

  it("a state with no evidence yet and one failure → not checked yet", () => {
    const s = state({ consecutiveFailures: 1 });
    delete s.latestEvidenceHash;
    delete s.lastOkAt;
    expect(programCheck(published, s)!.kind).toBe("not_checked_yet");
  });

  it("splits the sentence around the date for <time>", () => {
    const v = programCheck(published, state({ latestEvidenceHash: "sha256:bbb", pendingSince: "2026-12-14" }))!;
    expect(v.before + v.dateText + v.after).toBe(v.text);
  });
});

describe("policyCheck", () => {
  const item = { slug: "opt-fees-proposal", published: true, verifiedAt: "2026-12-01" };
  const sources = [
    { id: "federal-register", kind: "federal_register_query" as const, relatesTo: ["*"] },
    { id: "uscis-opt", kind: "guide_source" as const, relatesTo: ["opt-fees-proposal"] },
    { id: "pa-cpt", kind: "policy_page" as const, relatesTo: ["cpt-sevp-guidance-2026"] },
  ];

  it("unpublished, or published without verifiedAt → null", () => {
    expect(policyCheck({ ...item, published: false }, sources, {})).toBeNull();
    expect(policyCheck({ slug: item.slug, published: true }, sources, {})).toBeNull();
  });

  it("shows Reviewed <verifiedAt> with no pending note when nothing changed", () => {
    const v = policyCheck(item, sources, { "policy:federal-register": state() })!;
    expect(v.reviewed.text).toBe("Reviewed 1 Dec 2026");
    expect(v.pending).toBeUndefined();
  });

  it("a related guide source with pendingSince adds the pending note", () => {
    const v = policyCheck(item, sources, { "guide:uscis-opt": state({ pendingSince: "2026-12-10T06:00:00Z" }) })!;
    expect(v.pending?.text).toBe("A source changed on 10 Dec 2026. Update pending review.");
  });

  it("a source watching every item (*) counts", () => {
    const v = policyCheck(item, sources, { "policy:federal-register": state({ pendingSince: "2026-12-12" }) })!;
    expect(v.pending?.dateIso).toBe("2026-12-12");
  });

  it("the item's own key counts", () => {
    const v = policyCheck(item, [], { "policy:opt-fees-proposal": state({ pendingSince: "2026-12-11" }) })!;
    expect(v.pending?.dateIso).toBe("2026-12-11");
  });

  it("an unrelated source is ignored", () => {
    const v = policyCheck(item, sources, { "policy:pa-cpt": state({ pendingSince: "2026-12-12" }) })!;
    expect(v.pending).toBeUndefined();
  });

  it("several pending sources → the earliest date", () => {
    const v = policyCheck(item, sources, {
      "policy:federal-register": state({ pendingSince: "2026-12-15" }),
      "guide:uscis-opt": state({ pendingSince: "2026-12-03" }),
    })!;
    expect(v.pending?.dateIso).toBe("2026-12-03");
  });
});

describe("keys", () => {
  it("program, policy and guide keys", () => {
    expect(checkKey("program", "mayo-surf")).toBe("program:mayo-surf");
    expect(sourceCheckKey({ id: "uscis-opt", kind: "guide_source" })).toBe("guide:uscis-opt");
    expect(sourceCheckKey({ id: "nafsa-ds", kind: "policy_page" })).toBe("policy:nafsa-ds");
    expect(sourceCheckKey({ id: "federal-register", kind: "federal_register_query" })).toBe("policy:federal-register");
  });
});
