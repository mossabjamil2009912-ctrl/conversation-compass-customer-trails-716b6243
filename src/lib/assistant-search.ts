/** Search metadata travels inside the existing text stream, never as executable markup. */
export const SEARCH_MARKER = "\n<!--ACTES_SEARCH:";
export type SearchEvidence = { sources: { title: string; uri: string }[]; suggestions: string };

export function safeSearchUri(uri: string): string | null {
  try {
    const url = new URL(uri);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function searchEnabled(question: string): boolean {
  if (/سعر|أسعار|اسعار|بكم|فاتور|استهلاك|محط|عميل|هاتفي|عنواني|price|bill|customer|station|@|[0-9٠-٩۰-۹]{7,}/i.test(question)) return false;
  return /مواصف|مميزات|تقني|توافق|يدعم|انفرتر|إنفرتر|بطاري|ألواح|الواح|لوح|وزن|جهد|تيار|كفاءة|mppt|inverter|battery|spec|compatible|panel|deye|solis|huawei|jinko|longi|pylontech|سوليس|دايا|ديي|هواوي|جينكو|لونجي/i.test(question);
}

export function prefersProductResearch(question: string): boolean {
  return searchEnabled(question) && /مواصف|مميزات|ابحث|بحث|spec|research/i.test(question)
    && !/(?:أرسل|ارسل|أعطني|اعطني|افتح|تحميل|نزّل|نزل)\s+(?:لي\s+)?(?:الملف|ملف|الكتالوج|كتالوج|داتا|pdf)/i.test(question);
}

export function researchConversation<T extends { role: string; content: string }>(messages: T[]): T[] {
  return messages.filter((m) => m.role === "user").slice(-2)
    .filter((m, i, list) => i === list.length - 1 || (m.content.startsWith("المنتج المقصود في المتابعة:")
      && !/عميل|هاتف|عنوان|customer|phone|address|@|[0-9٠-٩۰-۹]{7,}/i.test(m.content)));
}

export function encodeSearchEvidence(evidence: SearchEvidence): string {
  return `${SEARCH_MARKER}${encodeURIComponent(JSON.stringify(evidence))}-->`;
}

export function splitSearchAnswer(content: string): { text: string; evidence?: SearchEvidence } {
  const start = content.indexOf(SEARCH_MARKER);
  if (start < 0) return { text: content };
  const text = content.slice(0, start);
  const end = content.indexOf("-->", start);
  if (end < 0) return { text };
  try {
    const raw: unknown = JSON.parse(decodeURIComponent(content.slice(start + SEARCH_MARKER.length, end)));
    if (!raw || typeof raw !== "object") return { text };
    const record = raw as Record<string, unknown>;
    const sources = (Array.isArray(record["sources"]) ? record["sources"] : []).slice(0, 12).flatMap((item: unknown) => {
      if (!item || typeof item !== "object") return [];
      const source = item as Record<string, unknown>;
      const uri = typeof source["uri"] === "string" ? safeSearchUri(source["uri"]) : null;
      return uri ? [{ uri, title: typeof source["title"] === "string" ? source["title"].slice(0, 200) : "المصدر" }] : [];
    });
    return { text, evidence: { sources, suggestions: typeof record["suggestions"] === "string" ? record["suggestions"].slice(0, 100000) : "" } };
  } catch { return { text }; }
}