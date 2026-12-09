import { describe, expect, test } from "vitest";
import { amountCents, emptyZakahInputs, estimateZakah, type ZakahInputs } from "./zakah-estimate";
const example: ZakahInputs = { cash: "1000", savings: "500", other: "0", liabilities: "500", nisab: "1000", standard: "silver", source: "Example supplied for learning", valuationDate: "2026-12-09", hawl: "yes", complex: "no" };
describe("educational zakah estimate", () => {
  test("requires explicit inputs, never simulation defaults", () => {
    expect(estimateZakah(emptyZakahInputs)).toBeNull();
    expect(estimateZakah({ ...example, other: "" })).toBeNull();
  });
  test("explains net wealth and applies 2.5% to all net wealth at nisab", () => {
    expect(estimateZakah(example)).toMatchObject({ assets: 1500, liabilities: 500, net: 1000, aboveNisab: true, estimate: 25 });
  });
  test("below nisab gives zero only under confirmed assumptions", () => {
    expect(estimateZakah({ ...example, nisab: "1000.01" })?.estimate).toBe(0);
  });
  test("liabilities never make net wealth negative", () => {
    expect(estimateZakah({ ...example, liabilities: "2000" })?.net).toBe(0);
  });
  test("unknown or unmet hawl withholds an estimate, not a zero ruling", () => {
    for (const hawl of ["no", "unsure"]) expect(estimateZakah({ ...example, hawl })?.estimate).toBeNull();
  });
  test("complex or uncertain asset treatment requires scholar guidance", () => {
    for (const complex of ["yes", "unsure"]) expect(estimateZakah({ ...example, complex })?.needsGuidance).toBe(true);
  });
  test("invalid monetary values and missing threshold evidence are rejected", () => {
    for (const value of ["-1", "NaN", "Infinity", "1.001", "1e6", "10000000001"]) expect(amountCents(value)).toBeNull();
    for (const patch of [{ nisab: "0" }, { source: " " }, { valuationDate: "2026-02-30" }, { standard: "" }]) expect(estimateZakah({ ...example, ...patch })).toBeNull();
  });
  test("rounds only the final estimate to cents", () => {
    expect(estimateZakah({ ...example, cash: "1000.20" })?.estimate).toBe(25.01);
  });
});
