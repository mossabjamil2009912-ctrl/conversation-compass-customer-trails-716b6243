import { z } from "zod";
import type { FaultRequest } from "./assistant-faults";

const DOMAINS: Record<string, string[]> = {
  Deye: ["deyeinverter.com"], Solis: ["solisinverters.com", "ginlong.com"],
  Huawei: ["huawei.com"], Growatt: ["growatt.com"], GoodWe: ["goodwe.com"],
};
export function manufacturerUrl(value: string, brand: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return null;
    return DOMAINS[brand]?.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`)) ? url.href : null;
  } catch { return null; }
}
export type FaultEvidence = { title: string; uri: string; page: number | null; text: string };
export const faultAnalysisSchema = z.object({
  model: z.string().max(120), code: z.string().max(20), conflict: z.boolean(),
  source: z.number().int().min(0), meaning: z.string().max(800), quote: z.string().max(1600),
  causes: z.array(z.object({ text: z.string().max(300), quote: z.string().max(600) })).max(5),
});
export const normalizeEvidence = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
export function containsIdentifier(text: string, id: string): boolean {
  const escaped = id.split("").map((c) => ".*+?^${}()|[]\\".includes(c) ? `\\${c}` : c).join("");
  return new RegExp(`(?<![a-z0-9-])${escaped}(?![a-z0-9-])`, "i").test(text);
}
export function validateFaultAnalysis(value: unknown, request: FaultRequest, sources: FaultEvidence[]) {
  const parsed = faultAnalysisSchema.safeParse(value);
  if (!parsed.success) return null;
  const data = parsed.data;
  const source = sources[data.source];
  if (!source || data.conflict || normalizeEvidence(data.model) !== normalizeEvidence(request.model) || data.code.toUpperCase() !== request.code.toUpperCase()) return null;
  const text = normalizeEvidence(source.text);
  const quote = normalizeEvidence(data.quote);
  if (!data.meaning.trim() || quote.length < 8 || !text.includes(quote) || !containsIdentifier(quote, request.code) || !containsIdentifier(text, request.model)) return null;
  // Causes must each be backed by a verbatim passage, not model inference alone.
  const causes = data.causes.filter((c) => c.quote.length >= 8 && text.includes(normalizeEvidence(c.quote)));
  return { ...data, causes, evidence: source };
}
