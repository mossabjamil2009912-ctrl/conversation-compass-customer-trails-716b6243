import { z } from "zod";
import { reportCategory } from "./report-spec";
import { pvConnectionsSchema } from "./system-edit";
export const DOCUMENT_KINDS = ["quote", "catalogs", "pvsyst", "sld", "feas"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];
export const DOCUMENT_LABELS: Record<DocumentKind, string> = {
  quote: "عرض السعر", catalogs: "كتالوجات المنتجات", pvsyst: "دراسة الأداء السنوي",
  sld: "مخطط SLD", feas: "دراسة الجدوى الاقتصادية",
};
export const documentWaitSeconds = (kind: DocumentKind) => kind === "quote" || kind === "catalogs" ? 0 : 300;
export const documentConfirmation = (kind: DocumentKind) =>
  `تم استلام طلب ${DOCUMENT_LABELS[kind]} لمنظومتك بنجاح. سيصلك الملف هنا على واتساب خلال ${documentWaitSeconds(kind) ? "دقائق" : "لحظات"}.`;
export const documentLink = (code: string) =>
  `https://wa.me/967785588400?text=${encodeURIComponent(`أرجو إرسال ملف منظومتي للرمز: ${code}`)}`;
export const documentFilename = (kind: DocumentKind) => `${DOCUMENT_LABELS[kind]}.pdf`;
export const documentDue = (now: number, kind: DocumentKind = "sld") => new Date(now + documentWaitSeconds(kind) * 1000).toISOString();
export function documentGate(row: { status: string; ready: boolean; send_after: string | null }, now: number) {
  if (row.status !== "queued") return "already";
  if (!row.ready || !row.send_after || now < Date.parse(row.send_after)) return "waiting";
  return "document";
}
export const documentLineSchema = z.object({
  key: z.string().max(100), name: z.string().max(500), unit: z.string().max(50).nullable().default(null),
  qty: z.number().positive().max(100000), price: z.number().nonnegative(),
  specs: z.array(z.string().max(1000)).max(200).default([]), category: z.string().nullish(),
  pvConnections: pvConnectionsSchema.optional(),
});
export const documentSnapshotSchema = z.object({
  pricingPolicy: z.literal("package-only-v1").default("package-only-v1"),
  lines: z.array(documentLineSchema).min(1).max(200), name: z.string().max(200).default("عميل ACTES"),
  phone: z.string().max(40).default(""), city: z.string().max(100).default(""),
  notes: z.string().max(2000).default(""), quoteNo: z.string().max(120).default("ACTES"),
  daily: z.number().nonnegative().nullable().default(null),
  loads: z.array(z.number().nonnegative()).length(24).nullable().default(null),
});
export type DocumentSnapshot = z.infer<typeof documentSnapshotSchema>;
export function documentCategory(line: { key: string; name: string; category?: string | null | undefined }) {
  return line.category || (/^ac_/i.test(line.key) ? "ac_panels" : /^DCBOX_/i.test(line.key) ? "dc_boxes" : /^PV_/.test(line.key) ? "panels" : /^INV_/.test(line.key) ? "inverters" : /^(BAT_|CAB_)/.test(line.key) ? "batteries" : reportCategory(line));
}
