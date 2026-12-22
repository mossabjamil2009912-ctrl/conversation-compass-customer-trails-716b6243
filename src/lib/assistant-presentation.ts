import { DOCUMENT_LABELS, documentWaitSeconds, type DocumentKind } from "./customer-documents";

export function assistantAnswerStyle(question: string): "detailed" | "focused" | "conversational" {
  // A targeted question wins even when it contains the word «مواصفات».
  if (/لماذا|ليش|ليه|كيف|اشرح|explain|why|how(?! many| much)/i.test(question)) return "detailed";
  if (/سعر|بكم|كم|عدد|mppt|price|how many|how much/i.test(question)) return "focused";
  return /مواصفات|مميزات|تفاصيل|مقارنه|مقارنة|specifications|specs|features|compare/i.test(question) ? "detailed" : "conversational";
}

export const assistantDelivery = (customer: boolean, kind: DocumentKind) =>
  customer && documentWaitSeconds(kind) > 0 ? "whatsapp" : "inline";

export function assistantRequestLink(kind: DocumentKind, quoteNo: string, code: string) {
  const message = `أريد ${DOCUMENT_LABELS[kind]} لمنظومة عرض السعر ${quoteNo}. رمز الطلب: ${code}`;
  return `https://wa.me/967785588400?text=${encodeURIComponent(message)}`;
}

export const assistantRequestNotice = (kind: DocumentKind) =>
  `لطلب ${DOCUMENT_LABELS[kind]} لمنظومتك، يُرجى إشعارنا وتأكيد طلبك عبر واتساب بالضغط على الزر أدناه وإرسال الرسالة الجاهزة. سيصلك ملف PDF على واتساب خلال دقائق من تأكيد الطلب.`;

export const CUSTOMER_PRICE_NOTICE = "أسعار المنتجات الفردية غير متاحة في مسار العملاء. يمكنك إنشاء عرض للمنظومة بإجمالي الحزمة، أو التواصل مع فريق ACTES لمعرفة سعر المنتج.";
export function isIndividualPriceQuestion(text: string) {
  return /سعر|أسعار|اسعار|بكم|كم\s+(?:ثمن|حق)|price|pricing|how much|cost/i.test(text)
    && !/منظوم|عرض\s*سعر|فاتور|استهلاك|system|quote|bill/i.test(text);
}