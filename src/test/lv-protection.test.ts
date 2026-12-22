import { describe, expect, it } from "vitest";
import { lvProtectionSwap } from "@/lib/lv-battery";
import { PRESETS, catalogKeyFor } from "@/lib/quote-calculations";
import { applyAutoRules, type CatItem, type QLine } from "@/lib/auto-rules";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

describe("6.2 kW lithium stand protection swap", () => {
  const base = { unit: "حبة", price: 1, specs: [], kind: "item", active: true };
  const items: CatItem[] = [
    { ...base, key: "BAT_FIDUS_PRO_5_12K", name: "بطارية فيدوس برو 5.12 كيلو", category: "batteries" },
    { ...base, key: "STAND_LITHIUM_6K", name: "استند منظومة ليثيوم 6 كيلو مع لوحة الحماية", category: "stands" },
    { ...base, key: "ac_01", name: "لوحة حماية تيار متردد سنجل فاز", category: "ac_panel", price: 35 },
  ];
  const legacy = PRESETS.find((p) => p.lines?.some((l) => l.key === "bot_r6_1"))!.lines!;
  const fidusLines: QLine[] = legacy.map((l) => l.key === "bot_r6_2"
    ? { ...l, key: "BAT_FIDUS_PRO_5_12K", name: "بطارية فيدوس برو 5.12 كيلو" }
    : { ...l });

  it("resolves real legacy preset keys when selecting Fidus Pro", () => {
    expect(lvProtectionSwap(legacy, "fp", catalogKeyFor))
      .toEqual({ from: "STAND_LITHIUM_6K", to: "ac_01" });
  });
  it("replaces the legacy stand with one live-price panel when Fidus is already present", () => {
    const out = applyAutoRules(fidusLines, items, catalogKeyFor, "res");
    expect(out.some((l) => /استند/.test(l.name))).toBe(false);
    expect(out.filter((l) => l.key === "ac_01")).toEqual([
      { key: "ac_01", name: items[2]!.name, unit: "حبة", price: 35, qty: 1, specs: [] },
    ]);
    expect(applyAutoRules(out, items, catalogKeyFor, "res")).toEqual(out);
  });
  it("does not duplicate an existing AC panel", () => {
    const out = applyAutoRules([...fidusLines,
      { key: "ac_01", name: items[2]!.name, unit: "حبة", price: 35, qty: 1, specs: [] },
    ], items, catalogKeyFor, "res");
    expect(out.some((l) => /استند/.test(l.name))).toBe(false);
    expect(out.filter((l) => l.key === "ac_01")).toHaveLength(1);
  });
  it("keeps UF5000 preset protection unchanged", () => {
    expect(applyAutoRules(legacy, items, catalogKeyFor, "res")).toEqual(legacy);
  });
  it("keeps the existing WhatsApp Fidus stand replacement aligned", () => {
    const workflow = JSON.parse(readFileSync("n8n/actes-whatsapp-bot-v35--0XTNcO8mFT8cXsEB.json", "utf8"));
    const code: string = workflow.nodes.find((n: { name: string }) => n.name === "State Machine").parameters.jsCode;
    const source = code.slice(code.indexOf("function resBatFp()"), code.indexOf("function resTotalOf("));
    const input = [["battery:5.12", "بطارية UF5000", [], "1 حبة", 1, 750],
      ["stand", "استند منظومة ليثيوم 6 كيلو مع لوحة الحماية", [], "1 حبة", 1, 100]];
    const out = runInNewContext(`${source}\nresBatSwap(input)`, {
      input, device_type: "resbat:resbat_fp", szCat: () => Object.fromEntries(items.map((i) => [i.key, i])),
    }) as unknown[][];
    expect(out.map((l) => l[0])).toEqual(["BAT_FIDUS_PRO_5_12K", "ac_01"]);
    expect(out[1]?.[5]).toBe(35);
  });
  it("swaps the 6.2 kW preset AC panel for UF5000 and restores it for Fidus Pro", () => {
    const lines = [{ key: "INV_LIPOWER_6_2K", qty: 1 }];
    expect(lvProtectionSwap(lines, "uf")).toEqual({ from: "ac_01", to: "STAND_LITHIUM_6K" });
    expect(lvProtectionSwap(lines, "fp")).toEqual({ from: "STAND_LITHIUM_6K", to: "ac_01" });
  });

  it.each([8, 12, 16, 20])("does not swap protection for a %i kW inverter", (kw) => {
    const lines = [
      { key: `INV_DEYE_${kw}K_1P`, qty: 1 },
      { key: "ac_01", qty: 1 },
    ];
    expect(lvProtectionSwap(lines, "uf")).toBeNull();
    expect(lvProtectionSwap(lines, "fp")).toBeNull();
  });

  it("does not enable the stand with absent or mixed inverter equipment", () => {
    expect(lvProtectionSwap([], "uf")).toBeNull();
    expect(lvProtectionSwap([{ key: "INV_LIPOWER_6_2K", qty: 0 }], "uf")).toBeNull();
    expect(
      lvProtectionSwap(
        [
          { key: "INV_LIPOWER_6_2K", qty: 1 },
          { key: "INV_DEYE_8K_1P", qty: 1 },
        ],
        "uf",
      ),
    ).toBeNull();
  });
});
