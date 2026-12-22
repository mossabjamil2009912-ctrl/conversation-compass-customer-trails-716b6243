import { describe, it, expect } from "vitest";
import { batteriesFor } from "@/lib/sizing";
import { DEFAULT_FORMULAS as F } from "@/lib/formulas";
import { optionsForResBill, dailyNeed, tiersFrom, tiersDayNight } from "@/components/QuoteBuilder";

describe("night batteries (no tolerance)", () => {
  it("tolerance removed", () => expect(F.batTol).toBe(0));
  // Approved DoD = 1: 23 × 70% = 16.1 kWh, so one 16 kWh battery is insufficient.
  it("adds a battery when night energy exceeds 16 kWh", () =>
    expect(batteriesFor(23, 70, false, F)).toBe(2));
  // Any shortfall requires another battery.
  it("adds a battery for any shortfall", () => expect(batteriesFor(23, 70, false, F)).toBe(2));
});
