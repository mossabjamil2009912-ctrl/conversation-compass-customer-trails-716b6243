import { describe, expect, it } from "vitest";
import { customStringPlan, editedSystemLines, pvConnectionsSchema, stringSummary } from "@/lib/system-edit";
import { sldData } from "@/lib/sld-data";
import { itemsFromLines } from "@/lib/report-items";
import { specFromLines, type ReportLine } from "@/lib/report-spec";
import { documentSnapshotSchema } from "@/lib/customer-documents";
import { buildSld } from "@/lib/sld-pdf";
import { PDFDocument } from "pdf-lib";

const spec = { kw: 8, invCount: 1, panels: 11, panelW: 720, batKwh: 0, three: false };
const key = "INV_DEYE_8K_1P";
const connections = [{ inverter: 1, mppt: 1, panels: 5 }, { inverter: 1, mppt: 2, panels: 6 }];
const lines: ReportLine[] = [
  { key, name: "إنفرتر دايا 8 كيلو", qty: 1, category: "inverters", price: 100 },
  { key: "PV_SUNTECH_720", name: "ألواح سنتك 720 وات", qty: 11, category: "panels", price: 10 },
  { key: "wire", name: "كابل", qty: 4, category: "ac_cables", price: 2 },
];
describe("system file edits", () => {
  it("reports actual independent lengths instead of an equal-length assumption", () => {
    expect(stringSummary(connections)).toBe("1 x 5 / 1 x 6");
  });
  it("keeps independent lengths and exact MPPT connections in the diagram", () => {
    const edited = editedSystemLines(lines, connections);
    const q = sldData(specFromLines(edited)!, itemsFromLines(edited));
    expect(q.plan.valid).toBe(true);
    expect(q.plan.connections).toEqual(connections);
    expect(q.tracks.map((t) => t.lengths)).toEqual([[5], [6]]);
  });
  it("rejects a panel total inconsistent with quantities", () => {
    expect(customStringPlan({ ...spec, panels: 12 }, key, connections).reason).toContain("مجموع");
  });
  it("rejects unequal lengths on the same MPPT", () => {
    expect(customStringPlan(spec, key, connections.map((c) => ({ ...c, mppt: 1 }))).reason).toContain("مختلفة");
  });
  it("rejects voltage violations", () => {
    expect(customStringPlan({ ...spec, panels: 2 }, key, [{ inverter: 1, mppt: 1, panels: 2 }]).reason).toContain("المسموح");
    expect(customStringPlan({ ...spec, panels: 25 }, key, [{ inverter: 1, mppt: 1, panels: 25 }]).valid).toBe(false);
  });
  it("rejects excessive current even when the number of inputs fits", () => {
    expect(customStringPlan({ ...spec, panels: 10 }, key, [{ inverter: 1, mppt: 1, panels: 5 }, { inverter: 1, mppt: 1, panels: 5 }]).reason).toContain("التيار");
  });
  it("rejects nonexistent inverters or trackers", () => {
    expect(customStringPlan(spec, key, connections.map((c) => ({ ...c, inverter: 2 }))).valid).toBe(false);
    expect(customStringPlan(spec, key, connections.map((c) => ({ ...c, mppt: 3 }))).valid).toBe(false);
  });
  it("requires recorded inverter limits and integer panel counts", () => {
    expect(customStringPlan(spec, "unknown", connections).valid).toBe(false);
    expect(pvConnectionsSchema.safeParse([{ inverter: 1, mppt: 1, panels: 5.5 }]).success).toBe(false);
  });
  it("updates any quantity without modifying source lines or prices", () => {
    const draft = lines.map((l) => l.key === "wire" ? { ...l, qty: 7.5 } : l);
    const edited = editedSystemLines(draft, null);
    expect(edited.find((l) => l.key === "wire")?.qty).toBe(7.5);
    expect(edited.reduce((s, l) => s + l.qty * (l.price ?? 0), 0)).toBe(225);
    expect(lines.find((l) => l.key === "wire")?.qty).toBe(4);
  });
  it("removes zero quantities and clears custom layout on return to automatic", () => {
    const custom = editedSystemLines(lines, connections);
    const edited = editedSystemLines(custom.map((l) => l.key === "wire" ? { ...l, qty: 0 } : l), null);
    expect(edited.some((l) => l.key === "wire")).toBe(false);
    expect(edited.some((l) => l.pvConnections)).toBe(false);
  });
  it("retains custom connections through persisted document snapshots", () => {
    const edited = editedSystemLines(lines, connections);
    const snapshot = documentSnapshotSchema.parse({ lines: edited });
    expect(snapshot.lines[0]?.pvConnections).toEqual(connections);
    expect(sldData(spec, itemsFromLines(snapshot.lines)).plan.connections).toEqual(connections);
  });
  it("includes all strings on continuation pages in both orientations", async () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ inverter: i + 1, mppt: 1, panels: 5 }));
    const equipment = itemsFromLines(editedSystemLines(lines, many));
    for (const orientation of ["landscape", "portrait"] as const) {
      const pdf = await PDFDocument.load(await buildSld("Test", { ...spec, invCount: 7, panels: 35 }, new Date(), equipment, { orientation }));
      expect(pdf.getPageCount()).toBe(2);
    }
  });
});