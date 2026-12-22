import { describe, expect, it } from "vitest";
import { applyAutoRules, emptyRule, type CatItem, type QLine } from "@/lib/auto-rules";

const base = { unit: "متر", price: 0, specs: [], kind: "item", active: true };
const items: CatItem[] = [
  { ...base, key: "INV_LIPOWER_6_2K", name: "إنفرتر ليوباور 6.2 كيلو", category: "inverters" },
  { ...base, key: "INV_DEYE_8K_1P", name: "إنفرتر دايا 8 كيلو", category: "inverters" },
  { ...base, key: "BAT_FIDUS_PRO_5_12K", name: "بطارية فيدوس برو 5.12 كيلو", category: "batteries" },
  { ...base, key: "BAT_FIDUS_16K", name: "بطارية فيدوس 16 كيلو", category: "batteries" },
  { ...base, key: "BAT_UF5000", name: "بطارية UF5000 5.12 كيلو", category: "batteries" },
  { ...base, key: "ITEM_MX0PQC3N", name: "كابل AC 2.5×2 مم", category: "ac_cables", auto_rules: [] },
  {
    ...base, key: "ITEM_MX0PS4UW", name: "كابل AC 4×2 مم", category: "ac_cables",
    auto_rules: [{ ...emptyRule(), scope: "custom", type: "all", match: "all", inv_kw: [6.2],
      bat_kwh: [5.12], battery_keys: ["BAT_FIDUS_PRO_5_12K"], battery_presence: "present", qty: 4 }],
  },
];
const line = (key: string, qty = 1): QLine => ({ key, name: key, qty, price: 0, specs: [], unit: null });
const run = (inv: string, battery?: string) => applyAutoRules(
  [line(inv, 2), ...(battery ? [line(battery)] : [])], items, (l) => l.key, "res",
);

describe("approved AC cable rules", () => {
  it("adds a fixed four metres for 6.2 kW with Fidus Pro 5.12, not per inverter", () => {
    expect(run("INV_LIPOWER_6_2K", "BAT_FIDUS_PRO_5_12K"))
      .toContainEqual(expect.objectContaining({ key: "ITEM_MX0PS4UW", qty: 4, auto: true }));
  });
  it.each(["BAT_FIDUS_16K", "BAT_UF5000", undefined])("does not substitute another battery: %s", (battery) => {
    expect(run("INV_LIPOWER_6_2K", battery).some((l) => l.key === "ITEM_MX0PS4UW")).toBe(false);
  });
  it("requires the 6.2 kW inverter even with the correct battery", () => {
    expect(run("INV_DEYE_8K_1P", "BAT_FIDUS_PRO_5_12K").some((l) => l.key === "ITEM_MX0PS4UW")).toBe(false);
  });
  it("never invents an automatic rule for the 2.5 mm cable", () => {
    expect(run("INV_LIPOWER_6_2K", "BAT_FIDUS_PRO_5_12K").some((l) => l.key === "ITEM_MX0PQC3N")).toBe(false);
  });
});