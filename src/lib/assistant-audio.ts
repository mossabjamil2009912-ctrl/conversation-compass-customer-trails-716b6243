import { z } from "zod";

export const MAX_RECORDING_BYTES = 10 * 1024 * 1024;
export const MAX_RECORDING_SECONDS = 90;
export const AUDIO_TYPES = ["audio/webm", "audio/mp4", "audio/ogg", "audio/wav", "audio/mpeg"] as const;
export const speechRequestSchema = z.object({ text: z.string().trim().min(1).max(600) });
export const transcriptSchema = z.object({ text: z.string().trim().max(2000), unclear: z.boolean() });
export function recordingError(size: number, type: string): string | null {
  if (size < 1024) return "التسجيل قصير أو فارغ؛ سجّل سؤالك مجدداً.";
  if (size > MAX_RECORDING_BYTES) return "التسجيل كبير؛ سجّل رسالة أقصر من 90 ثانية.";
  if (!AUDIO_TYPES.some((t) => t === type.split(";")[0])) return "صيغة التسجيل غير مدعومة؛ جرّب متصفحاً آخر أو اكتب سؤالك.";
  return null;
}
/** Preserve tables, numbers and fault codes; strip only visual markup and URLs. */
export function speechSegments(raw: string): string[] {
  const clean = raw.replace(/\n<!--ACTES_SEARCH:[\s\S]*$/, "")
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .split("\n").filter((line) => !/^\s*\|?\s*:?-{3,}/.test(line)).join("\n")
    .replace(/[|]/g, "، ").replace(/[*#_`>]/g, "").replace(/\s+/g, " ").trim();
  const words = clean.split(" ");
  const parts: string[] = [];
  let part = "";
  for (const word of words) {
    if (part && part.length + word.length + 1 > 450) { parts.push(part); part = ""; }
    // Bound pathological unbroken strings without silently dropping content.
    if (word.length > 450) {
      if (part) { parts.push(part); part = ""; }
      for (let i = 0; i < word.length; i += 450) parts.push(word.slice(i, i + 450));
    } else part = part ? `${part} ${word}` : word;
  }
  if (part) parts.push(part);
  return parts;
}
