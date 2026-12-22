import { documentCategory, type DocumentSnapshot, type DocumentKind } from "./customer-documents";
import { specFromLines } from "./report-spec";
import { itemsFromLines, itemLabel } from "./report-items";
import { SANAA_SITE, simulate } from "./pvsyst-calc";
import { catalogKeyFor } from "./quote-calculations";
/** Same quote-derived generators for both entry points; no independent pricing or sizing. */
export async function renderCustomerDocument(kind: DocumentKind, snapshot: DocumentSnapshot, origin: string) {
  const lines = snapshot.lines.map((l) => ({ ...l, category: documentCategory(l), catalogKey: catalogKeyFor(l) || l.key }));
  if (kind === "quote") {
    const { quoteBody } = await import("./quote-document");
    const { css, html } = quoteBody(snapshot.quoteNo, { name: snapshot.name, phone: snapshot.phone, city: snapshot.city }, lines, snapshot.notes, origin, true);
    const ar = (await import("../../public/fonts/cairo-ar.woff2.local.json")).default;
    const la = (await import("../../public/fonts/cairo-la.woff2.local.json")).default;
    const fonts = [ar,la].map((f,i) => `@font-face{font-family:Cairo;src:url('${f.url}');font-weight:200 1000;unicode-range:${i===0 ? "U+0600-06FF,U+0750-077F,U+08A0-08FF,U+200C-200E,U+FB50-FDFF,U+FE70-FEFC" : "U+0000-00FF,U+0131,U+0152-0153,U+2000-206F,U+20AC,U+2122,U+2212"}}`).join("");
    return { html: `<!doctype html><html dir="rtl"><head><meta charset="utf-8"><style>@page{size:A4;margin:8mm 10mm}body{margin:0}${fonts}${css}</style></head><body>${html}</body></html>`, layout: "flow" as const };
  }
  const spec = specFromLines(lines);
  if (!spec) throw new Error("لا تتوفر بيانات كافية للدراسة أو المخطط");
  const items = itemsFromLines(lines);
  const site = { ...SANAA_SITE, tilt: 15, dir: "s" as const };
  if (kind === "sld") {
    const { buildSld } = await import("./sld-pdf");
    return { bytes: await buildSld(snapshot.name, spec, new Date(), items, { theme: "light", orientation: "portrait" }) };
  }
  if (kind === "pvsyst") {
    const { buildReport } = await import("./pvsyst-pdf");
    return { bytes: await buildReport(`${snapshot.name} — بيانات صنعاء المرجعية`, { ...spec, dailyKwh: snapshot.daily, loads: snapshot.loads, pitch: 5 }, site, new Date(), items) };
  }
  if (kind !== "feas") throw new Error("نوع الملف غير مدعوم");
  const { feasibility } = await import("./feasibility-calc");
  const { feasibilityHtml } = await import("./feasibility-report");
  const { simulateDay } = await import("./feasibility-day");
  const sim = simulate({ ...spec, dailyKwh: snapshot.daily, loads: snapshot.loads, pitch: 5 }, site);
  const day = simulateDay({ dailyPvKwh: sim.produced / 365, batKwh: spec.batKwh, invKw: spec.kw * spec.invCount, dailyLoadKwh: snapshot.daily, loads: snapshot.loads });
  const calc = feasibility({ capex: lines.reduce((s,l) => s + l.price * l.qty,0), annualKwh: Math.round(snapshot.daily ? Math.min(sim.produced,snapshot.daily * 365) : sim.produced), dieselPrice: 1.1, batteryCapex: lines.filter((l) => l.category === "batteries").reduce((s,l) => s + l.price*l.qty,0) });
  return { html: feasibilityHtml(calc, { company: snapshot.name, city: "بيانات صنعاء المرجعية — الموقع الفعلي غير محدد", reference: snapshot.quoteNo, kwp: sim.kwp, panels: spec.panels, panelW: spec.panelW, invKw: spec.kw * spec.invCount, invCount: spec.invCount, invName: itemLabel(items.inverter), batKwh: spec.batKwh, batCount: items.battery?.qty, batName: itemLabel(items.battery), day, areaM2: sim.area, gcrPct: sim.gcr }), layout: "pages" as const };
}
