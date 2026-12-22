import { z } from "zod";
import { F, maxPerString, type Formulas } from "./formulas";
import type { SystemSpec } from "./pvsyst-calc";
import type { StringPlan } from "./string-layout";
import { reportCategory, type ReportLine } from "./report-spec";

export const pvConnectionsSchema = z.array(z.object({
  inverter: z.number().int().positive().max(100000),
  mppt: z.number().int().positive().max(100),
  panels: z.number().int().positive().max(100000),
})).min(1).max(200);
export type PvConnection = z.infer<typeof pvConnectionsSchema>[number];
export function stringSummary(connections: PvConnection[]): string {
  const counts = new Map<number, number>();
  for (const c of connections) counts.set(c.panels, (counts.get(c.panels) ?? 0) + 1);
  return [...counts].map(([panels, count]) => `${count} x ${panels}`).join(" / ");
}

/** Validate the exact user connections; never silently redistribute a custom plan. */
export function customStringPlan(spec: SystemSpec, key: string, connections: PvConnection[], f: Formulas = F): StringPlan {
  const lengths = connections.map((c) => c.panels);
  const plan = { connections, lengths, strings: lengths.length, per: Math.max(0, ...lengths) };
  const bad = (reason: string): StringPlan => ({ ...plan, valid: false, reason });
  if (!pvConnectionsSchema.safeParse(connections).success) return bad("عدد الألواح والإنفرتر والمدخل يجب أن تكون أعداداً صحيحة موجبة");
  if (lengths.reduce((a, b) => a + b, 0) !== spec.panels) return bad("مجموع ألواح الاسترنقات لا يساوي كمية الألواح في المنظومة");
  const limits = f.pvLimits[key];
  if (!limits) return bad("حدود مداخل هذا الإنفرتر غير مسجلة؛ استخدم التوزيع التلقائي");
  const small = spec.panelW === 595;
  const voc = small ? 51.81 : f.panelVoc, vmp = small ? 43.02 : f.panelVmp;
  const imp = small ? 13.83 : f.panelImp, isc = small ? 14.56 : f.panelIsc;
  const max = Math.min(maxPerString(/_HV$/.test(key) ? "hv" : spec.three, { ...f, panelVoc: voc }), Math.floor(limits.vdc / (voc * f.coldFactor)), Math.floor(limits.max / (vmp * f.vmpColdFactor)));
  const min = Math.ceil(limits.min / (vmp * f.vmpHotFactor));
  for (const [i, c] of connections.entries()) {
    if (c.inverter > spec.invCount || c.mppt > limits.inputs.length) return bad(`استرنق ${i + 1}: الإنفرتر أو مدخل MPPT غير موجود`);
    if (c.panels < min || c.panels > max) return bad(`استرنق ${i + 1}: عدد الألواح المسموح من ${min} إلى ${max}`);
    const group = connections.filter((x) => x.inverter === c.inverter && x.mppt === c.mppt);
    if (group.some((x) => x.panels !== c.panels)) return bad("لا يمكن توصيل استرنقات مختلفة الطول على نفس مدخل MPPT");
    const idx = c.mppt - 1;
    if (group.length > (limits.inputs[idx] ?? 0) || group.length * imp > (limits.amps[idx] ?? 0) + 1e-9 || ((limits.isc[idx] ?? 0) > 0 && group.length * isc > (limits.isc[idx] ?? 0) + 1e-9)) return bad(`إنفرتر ${c.inverter} / MPPT ${c.mppt}: تجاوز عدد المداخل أو حد التيار`);
    const panels = connections.filter((x) => x.inverter === c.inverter).reduce((s, x) => s + x.panels, 0);
    const maxKw = f.pvMax[key] ?? (key === "INV_LIPOWER_1_6K" ? 2 : key === "INV_LIPOWER_6_2K" ? 8.5 : 0);
    if (maxKw && panels * (spec.panelW ?? f.panelW) > maxKw * 1000 + 1e-9) return bad(`إنفرتر ${c.inverter}: قدرة الألواح تتجاوز الحد المسموح`);
  }
  return { ...plan, valid: true, reason: "" };
}

export function editedSystemLines(lines: ReportLine[], connections: PvConnection[] | null): ReportLine[] {
  let attached = false;
  return lines.filter((l) => l.qty > 0).map((line) => {
    const { pvConnections: _old, ...l } = line;
    if (!attached && connections && reportCategory(l) === "inverters") {
      attached = true;
      return { ...l, pvConnections: connections.map((c) => ({ ...c })) };
    }
    return l;
  });
}