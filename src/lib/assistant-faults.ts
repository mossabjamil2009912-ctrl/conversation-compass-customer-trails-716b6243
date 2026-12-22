/** Fault codes are identifiers, not quantities: preserve prefixes and zero padding. */
const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));
export function isFaultQuestion(text: string): boolean {
  // Application/login/billing errors are not inverter diagnostics.
  if (/فاتور|عرض\s*سعر|تسجيل\s*الدخول|كود\s*(?:الدخول|التحقق)|ميكروفون|طباعة/i.test(text) &&
      !/انفرتر|إنفرتر|inverter|deye|solis|huawei|سوليس|هواوي|\b[FEW]\s*\d{1,4}\b/i.test(digits(text))) return false;
  return /دخان|احتراق|شرر|صعق|عطل|اعطال|أعطال|كود|خطأ|fault|error\s*code|alarm|نفس\s+(?:الكود|المشكلة)/i.test(text) || /\bF\s*\d{1,3}\b/i.test(digits(text));
}
export type FaultRequest = { brand: string; model: string; code: string; hazard: boolean };
function brand(text: string): string {
  if (/deye|دا[يى]ا?|ديي|دِيِه/i.test(text)) return "Deye";
  if (/solis|سوليس/i.test(text)) return "Solis";
  if (/huawei|هواوي/i.test(text)) return "Huawei";
  if (/growatt|جروات|غروات/i.test(text)) return "Growatt";
  if (/goodwe|جودوي|غودوي/i.test(text)) return "GoodWe";
  return "";
}
function model(text: string): string {
  const clean = digits(text);
  return clean.match(/\b(?:SUN|RHI|S[56]|SUN2000|SPH|MIN|MOD|GW)[-\w.]+\b/i)?.[0]?.toUpperCase() ?? "";
}
function code(text: string): string {
  const clean = digits(text);
  return clean.match(/\b(F|E|W)\s*(\d{1,4})\b/i)?.slice(1).join("").toUpperCase() ??
    clean.match(/(?:كود|خطأ|fault|error(?:\s*code)?|alarm)\s*(?:رقم\s*)?[:：]?\s*(\d{1,4})(?!\d)/i)?.[1] ?? "";
}
export function faultRequest(question: string, earlier: string[]): FaultRequest {
  const history = [...earlier].reverse();
  const latestBrand = brand(question);
  const previousBrand = history.map(brand).find(Boolean) ?? "";
  const changed = Boolean(latestBrand && previousBrand && latestBrand !== previousBrand);
  const previousModel = history.map(model).find(Boolean) ?? "";
  const latestModel = model(question);
  const changedModel = Boolean(latestModel && previousModel && latestModel !== previousModel);
  return { brand: latestBrand || previousBrand, model: latestModel || (changed ? "" : previousModel),
    code: code(question) || (changed || changedModel ? "" : history.map(code).find(Boolean) ?? ""), hazard: /دخان|احتراق|حريق|شرر|صعق|smoke|burn|fire|shock/i.test(question) };
}
export const FAULT_SAFETY = "لا تفتح الانفرتر ولا تلمس التوصيلات أو تتجاوز الحماية. الفحص الكهربائي وتغيير الإعدادات يحتاجان فنياً مؤهلاً.";
export const HAZARD_SAFETY = "إذا ظهر دخان أو رائحة احتراق أو شرر، ابتعد عن الجهاز وأوقف استخدامه، ولا تلمسه أو تحاول فتحه. تواصل مع فني مؤهل، ومع الطوارئ المحلية عند وجود حريق أو خطر مباشر.";
export function faultClarification(request: FaultRequest): string | null {
  const prefix = request.hazard ? `${HAZARD_SAFETY}\n\n` : "";
  if (!request.brand) return `${prefix}ما الشركة المصنعة والموديل المكتوبان على ملصق الانفرتر؟ معنى الكود يختلف بين الأجهزة.`;
  if (!request.code) return `${prefix}ما كود العطل الظاهر كما هو، بما فيه الحروف والأصفار؟`;
  if (!request.model) return `${prefix}ما موديل انفرتر ${request.brand} الكامل المكتوب على الملصق؟ لن أحدد معنى ${request.code} قبل مطابقة دليل جهازك.`;
  return null;
}
export function faultSearchQuery(request: FaultRequest): string {
  // Only recognized technical fields; never include the raw conversation or customer details.
  return `${request.brand} ${request.model} ${request.code} inverter fault code official user manual`;
}
