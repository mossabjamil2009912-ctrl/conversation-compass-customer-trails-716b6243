import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { applyAutoRules, emptyRule, type AutoRule, type CatItem, type QLine } from "@/lib/auto-rules";

const base = { unit: "حبة", price: 1, specs: [], kind: "item", active: true };
const batteries: CatItem[] = [
  { ...base, key: "BAT_UF5000", name: "بطارية UF5000 5.12 كيلو", category: "batteries" },
  { ...base, key: "BAT_FIDUS_PRO_5_12K", name: "بطارية فيدوس برو 5.12 كيلو", category: "batteries" },
  { ...base, key: "INV8", name: "إنفرتر 8 كيلو", category: "inverters" },
];
const line = (key: string, qty = 1): QLine => ({ key, name: key, unit: null, price: 1, qty, specs: [] });
const workflow = JSON.parse(readFileSync("n8n/actes-whatsapp-bot-v35--0XTNcO8mFT8cXsEB.json", "utf8")) as {
  nodes: { name: string; parameters: { jsCode?: string } }[];
};
const code = workflow.nodes.find((n) => n.name === "State Machine")?.parameters.jsCode ?? "";
const start = code.indexOf("function ACTES_AUTO_ADD");
if (start < 0) throw new Error("Missing bot auto-add");
const source = code.slice(start, code.indexOf("\n}", start) + 2);
function run(lines: QLine[], rule: AutoRule, bot: boolean): boolean {
  const items: CatItem[] = [...batteries, { ...base, key: "EXTRA", name: "استند", category: "other", auto_rules: [rule] }];
  const result: QLine[] = bot ? runInNewContext(`${source}\nACTES_AUTO_ADD(list)`, {
    list: lines.map((l) => ({ ...l, cat_key: l.key })),
    actesLiveKey: (l: QLine) => l.key,
    $getWorkflowStaticData: () => ({ actesCatalog: { ITEMS: Object.fromEntries(items.map((i) => [i.key, i])), AUTO_RULES: { EXTRA: [rule] } } }),
  }) : applyAutoRules(lines, items, (l) => l.key, "res");
  return result.some((l) => l.key === "EXTRA");
}
for (const bot of [false, true]) {
  describe(bot ? "WhatsApp battery model rules" : "Application battery model rules", () => {
    const rule = { ...emptyRule(), scope: "custom" as const, bat_kwh: [5.12], battery_keys: ["BAT_UF5000"] };
    it("restricts UF5000 to that model despite Fidus Pro sharing its capacity", () => {
      expect(run([line("BAT_UF5000")], rule, bot)).toBe(true);
      expect(run([line("BAT_FIDUS_PRO_5_12K")], rule, bot)).toBe(false);
    });
    it("allows choosing only Fidus Pro", () => {
      const fidus = { ...rule, battery_keys: ["BAT_FIDUS_PRO_5_12K"] };
      expect(run([line("BAT_FIDUS_PRO_5_12K")], fidus, bot)).toBe(true);
      expect(run([line("BAT_UF5000")], fidus, bot)).toBe(false);
    });
    it("preserves capacity-only rules without a model field", () => {
      const { battery_keys: _keys, ...legacy } = rule;
      expect(run([line("BAT_UF5000")], legacy, bot)).toBe(true);
      expect(run([line("BAT_FIDUS_PRO_5_12K")], legacy, bot)).toBe(true);
    });
    it("allows several selected models and any-model reset", () => {
      for (const battery_keys of [["BAT_UF5000", "BAT_FIDUS_PRO_5_12K"], []]) {
        expect(run([line("BAT_UF5000")], { ...rule, battery_keys }, bot)).toBe(true);
        expect(run([line("BAT_FIDUS_PRO_5_12K")], { ...rule, battery_keys }, bot)).toBe(true);
      }
    });
    it("does not bypass the chosen model when another OR condition matches", () => {
      expect(run([line("INV8"), line("BAT_FIDUS_PRO_5_12K")], { ...rule, inv_kw: [8], match: "any" }, bot)).toBe(false);
    });
    it("ignores a zero quantity or missing selected battery", () => {
      expect(run([line("BAT_UF5000", 0)], rule, bot)).toBe(false);
      expect(run([], rule, bot)).toBe(false);
    });
    it("supports a model condition alone, without a capacity", () => {
      expect(run([line("BAT_UF5000")], { ...rule, bat_kwh: [] }, bot)).toBe(true);
      expect(run([line("BAT_FIDUS_PRO_5_12K")], { ...rule, bat_kwh: [] }, bot)).toBe(false);
    });
  });
}