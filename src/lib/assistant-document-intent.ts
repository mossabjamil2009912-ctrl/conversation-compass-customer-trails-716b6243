import { normalizeProductText } from "./catalog-pick";
import type { DocumentKind } from "./customer-documents";

/** Document actions are distinct from questions about what a document means. */
export function assistantDocumentIntent(text: string): DocumentKind | "study-choice" | null {
  const t = normalizeProductText(text).trim();
  if (/كيف|لماذا|ما هو|ماهي|ما هي|اشرح|معنى|تعريف|الفرق|هل يمكن/.test(t)) return null;
  if (/كتالوجات?\s*(?:المنتجات|المنظوم|منظوم)|كتالوجاتها/.test(t)) return "catalogs";
  if (/مخطط|\bsld\b/i.test(t)) return "sld";
  if (/جدوى|اقتصادي/.test(t)) return "feas";
  if (/اداء|سنوي|انتاج|pvsyst/i.test(t) && /دراس|تقرير|pvsyst/i.test(t)) return "pvsyst";
  if (/^(?:ارسل(?:ه|ها|لي)?\s*|افتح\s*|هات\s*)?(?:عرض السعر|ملف العرض|pdf)\s*[؟?!]*$/i.test(t)) return "quote";
  if (/دراس/.test(t) && t.length < 100 && !/\d|استهلاك|فاتور|عدل|غير/.test(t)) return "study-choice";
  return null;
}