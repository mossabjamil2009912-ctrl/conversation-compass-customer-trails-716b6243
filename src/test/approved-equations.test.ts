import { describe, expect, it } from "vitest";
import { DEFAULT_FORMULAS, mergeFormulas } from "@/lib/formulas";

describe("owner-approved equation defaults", () => {
  const approved = {
    days: 30,
    sun: 5.5,
    dod: 1,
    dcCablePerString: 30,
    coldFactor: 1,
    vmaxSingle: 425,
    vmaxThree: 750,
    vmaxHV: 950,
    lvMaxKw: 20,
    m1MinBat: 12,
  };
  it.each(Object.entries(approved))("uses approved %s = %s even without saved settings", (key, value) => {
    expect(DEFAULT_FORMULAS[key as keyof typeof DEFAULT_FORMULAS]).toBe(value);
    expect(mergeFormulas(null)[key as keyof typeof DEFAULT_FORMULAS]).toBe(value);
  });
  it("uses 3 kWh for the fourth and fifth residential ranges", () => {
    expect(mergeFormulas(null).resRanges.slice(3, 5)).toEqual([[3], [3]]);
  });
  it("continues to respect later owner edits instead of forcing defaults", () => {
    expect(mergeFormulas({ days: 28, sun: 6, dcCablePerString: 45, m1MinBat: 13 }))
      .toMatchObject({ days: 28, sun: 6, dcCablePerString: 45, m1MinBat: 13 });
  });
});