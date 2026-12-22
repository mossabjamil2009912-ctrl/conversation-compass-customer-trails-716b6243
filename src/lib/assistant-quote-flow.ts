import {
  customerQuote,
  type AnswerValue,
  type QuoteContext,
  type QuoteState,
  type QuoteResult,
} from "./customer-quote-engine";
import { normalizeBotInput } from "./customer-quote-bot";
export type QuoteFact = { step: string; value: AnswerValue };
export const quoteText = (s: string) =>
  normalizeBotInput(s)
    .replace(/[أإآ]/g, "ا")
    .replace(/[\u064B-\u065F]/g, "")
    .replace(/ى/g, "ي")
    .replace(/[٬,](?=\d{3}(?:\D|$))/g, "");
export const wantsQuote = (s: string) =>
  /عرض|منظوم.*مناسب|(?:اريد|جهز|هات).*منظوم|استهلك|استهلاكي|استهلاك|فاتور|ديزل.*\d|quote/i.test(
    quoteText(s),
  );
export const wantsStudy = (s: string) => /دراس|مخطط|SLD|PVsyst/i.test(s);
/** The assistant does not offer restart; completed quotes use their dedicated document actions. */
export function assistantStepOptions<T extends { id: string; disabled?: boolean }>(options: T[], terminal: boolean): T[] {
  return options.filter((o) => !o.disabled && !terminal && o.id !== "reset");
}
export const wantsQuoteFile = (s: string) =>
  /^(?:ارسل(?:ه|ها|لي)?\s*)?(?:الملف|ملف العرض|عرض السعر|pdf)\s*[؟?!]*$/i.test(quoteText(s));
/** Only the canonical engine validates answers, options, quantities and prices. */
export function advanceQuote(state: QuoteState, facts: QuoteFact[], context: QuoteContext) {
  let result = customerQuote({ state, action: "refresh" }, context);
  const used = new Set<string>();
  for (let i = 0; i < 80 && !result.step.terminal; i++) {
    const fact = facts.find((f) => f.step === result.step.id && !used.has(f.step));
    if (!fact) break;
    const next = customerQuote(
      { state: result.state, action: "answer", value: fact.value },
      context,
    );
    if (next.error) {
      result = next;
      break;
    }
    used.add(fact.step);
    result = next;
  }
  return { result, remaining: facts.filter((f) => !used.has(f.step)) };
}
const NUMBERS: Record<string, number> = {
  صفر: 0, واحد: 1, واحدة: 1, اثنين: 2, اثنان: 2, ثنين: 2,
  ثلاثة: 3, ثلاث: 3, اربعة: 4, اربع: 4, خمس: 5,
  ستة: 6, ست: 6, سبعة: 7, سبع: 7, ثمانية: 8, ثمان: 8,
  تسعة: 9, تسع: 9, احد: 1, احدي: 1, اثنا: 2, اثني: 2,
  مئة: 100, مئتان: 200, مائتين: 200, مائتان: 200,
  ثلاثمائة: 300, ثلاثمئة: 300, اربعمائة: 400, اربعمئة: 400,
  خمسمائة: 500, خمسمئة: 500, ستمائة: 600, ستمئة: 600,
  خمسمية: 500, ثلاثمية: 300, اربعمية: 400, ستمية: 600,
  سبعمائة: 700, سبعمئة: 700, ثمانمائة: 800, ثمانمئة: 800,
  تسعمائة: 900, تسعمئة: 900, نصف: 0.5, نص: 0.5, ربع: 0.25,
  الف: 1000,
  الفين: 2000,
  خمسة: 5,
  عشر: 10,
  عشرة: 10,
  عشرين: 20,
  عشرون: 20,
  ثلاثين: 30,
  ثلاثون: 30,
  اربعين: 40,
  اربعون: 40,
  خمسين: 50,
  خمسون: 50,
  ستين: 60,
  ستون: 60,
  سبعين: 70,
  سبعون: 70,
  ثمانين: 80,
  ثمانون: 80,
  تسعين: 90,
  تسعون: 90,
  مية: 100,
  مائة: 100,
  مئتين: 200,
  ميتين: 200,
};
export function statedNumber(s: string): number | null {
  const t = quoteText(s).trim();
  let total = 0, group = 0, found = false;
  const scales: Record<string, number> = { الف: 1000, الاف: 1000, مليون: 1_000_000, ملايين: 1_000_000 };
  for (const raw of t.split(/\s+/)) {
    const word = NUMBERS[raw] !== undefined ? raw : raw.replace(/^و(?=.)/, "");
    if (!word) continue;
    if (word === "الفين" || word === "مليونين") {
      total += word === "الفين" ? 2000 : 2_000_000;
      found = true;
    } else if (scales[word]) {
      total += (group || 1) * scales[word]!;
      group = 0;
      found = true;
    } else {
      const n = /^\d+(?:\.\d+)?$/.test(word) ? Number(word) : NUMBERS[word];
      if (n === undefined) break;
      // "خمسة عشر" = 15, not 5 plus an unrelated number.
      group += n;
      found = true;
    }
  }
  return found && Number.isFinite(total + group) ? total + group : null;
}
/** Explicit periods only; a billing month is 30 days, a week is seven, never four weeks/month. */
export function statedPeriod(text: string): { hours: number; label: string } | null {
  const t = quoteText(text).replace(/ساعه/g, "ساعة").replace(/دقيقه/g, "دقيقة");
  const explicit = t.match(/(?:خلال|في|كل|لمدة|مده)\s+(.+?)(?:\s|$)(يوم(?:ا|ين)?|ايام|اسبوع(?:ا|ين)?|اسابيع|شهر(?:ا|ين)?|اشهر|ساعة|ساعتين|ساعات|دقيقة|دقائق)(?=\s|$)/);
  const special = t.match(/(?:خلال|في|كل|لمدة)\s+(?:ال)?(نصف|نص|ربع)\s*(?:ال)?(ساعة|يوم|شهر)(?=\s|$)/);
  if (special) {
    const scale = special[2] === "ساعة" ? 1 : special[2] === "يوم" ? 24 : 720;
    return { hours: (special[1] === "ربع" ? 0.25 : 0.5) * scale, label: special[0] };
  }
  if (explicit) {
    const n = statedNumber(explicit[1] ?? "");
    const unit = explicit[2] ?? "";
    const scale = /دقيق/.test(unit) ? 1 / 60 : /ساع/.test(unit) ? 1 : /اسبوع|اسابيع/.test(unit) ? 168 : /شهر|اشهر/.test(unit) ? 720 : 24;
    if (n !== null && n > 0) return { hours: n * scale, label: explicit[0] };
  }
  const simple = t.match(/(?:خلال|في|كل|لمدة)\s+(?:ال)?(ساعتين|ساعة|يومين|يوم|اسبوعين|اسبوع|شهرين|شهر)(?=\s|$)|(?:شهريا|شهري|الشهرية|اسبوعيا|يوميا|يومي|اليومي|بالساعة|ساعيا)/);
  if (!simple) return null;
  const label = simple[0];
  const scale = /ساع/.test(label) ? 1 : /اسبوع/.test(label) ? 168 : /شهر/.test(label) ? 720 : 24;
  return { hours: scale * (/ين$/.test(label) ? 2 : 1), label };
}
export function consumptionUnderstanding(text: string) {
  const t = quoteText(text);
  const match = t.match(/(?:فاتورتي|فاتورة|ادفع|استهلك|استهلاكي|استهلاك|ديزل)(?:\s+(?:الشهرية|شهريا|شهري|الشهري|اليومي|يوميا|يومي|كل شهر|كل يوم|هي|هو|تساوي))?\s*[:=]?\s*(.+)/);
  const diesel = /ديزل|لتر/.test(t);
  const amount = (match ? statedNumber(match[1] ?? "") : null) ?? (diesel ? statedNumber(t) : null);
  const period = statedPeriod(t);
  const bill = /فاتور|ادفع/.test(t);
  let note = "", clarification = "";
  let value = amount;
  let unit: "month" | "day" | undefined;
  if (amount !== null && period) {
    if (bill) {
      value = amount * 720 / period.hours;
      note = `فهمت أن فاتورتك ${amount.toLocaleString("en-US")} ريال ${period.label}؛ المعادل الشهري ${Number(value.toFixed(2)).toLocaleString("en-US")} ريال، على أساس شهر من 30 يوماً.`;
    } else if (diesel && period.hours !== 720) {
      value = null;
      const rate = Number((amount / period.hours).toFixed(3));
      clarification = `استهلاكك ${amount} لتر ${period.label} يعادل ${rate} لتر في الساعة عند نفس المعدل. كم ساعة وكم يوم يعمل المولد شهرياً؟ أحتاج التشغيل الفعلي لحساب الديزل الشهري.`;
    } else if (/كيلوواط(?![-\s]*ساعة)|\bkw\b/i.test(t)) {
      value = null;
      clarification = "هل تقصد طاقة مستهلكة بالكيلوواط-ساعة أم قدرة جهاز بالكيلوواط؟ قدرة الجهاز لا تُضاعف بسبب مدة التشغيل.";
    } else if (period.hours < 24) {
      value = null;
      const rate = Number((amount / period.hours).toFixed(3));
      clarification = `إذا كنت تقصد ${amount} كيلوواط-ساعة ${period.label}، فهذا يعادل ${rate} كيلوواط-ساعة خلال ساعة عند نفس معدل الاستهلاك. كم ساعة تعمل يومياً، وفي أي فترات؟ لا أفترض تشغيلك طوال اليوم.`;
    } else if (diesel) {
      value = amount;
    } else {
      unit = period.hours >= 720 ? "month" : "day";
      value = amount * (unit === "month" ? 720 : 24) / period.hours;
      note = `الاستهلاك ${amount} ${period.label} يعادل ${Number(value.toFixed(3))} كيلوواط-ساعة ${unit === "month" ? "شهرياً" : "يومياً"}.`;
    }
  }
  if (amount !== null && !period && /خلال|في\s+|كل\s+|لمدة|سنو|سنة|موسم/.test(t)) {
    value = null;
    clarification = "ما المدة التي يغطيها هذا المبلغ أو الاستهلاك تحديداً؟ أحتاجها لحساب المعادل الصحيح، ولا أعتبره شهرياً تلقائياً.";
  }
  return { amount, period, bill, value, unit, note, clarification };
}
/** Deterministic extraction for unambiguous inputs; richer language uses the contextual extractor. */
export function simpleFacts(text: string, step: string): QuoteFact[] {
  const t = quoteText(text),
    facts: QuoteFact[] = [];
  const add = (step: string, value: AnswerValue) => facts.push({ step, value });
  const system = /(?:سكني|منزلي)/.test(t) ? "res" : /تجاري/.test(t) ? "com" : undefined;
  if (system) add("system", system);
  const bill = t.match(
    /(?:فاتورتي|فاتورة|ادفع)(?:\s+(?:الشهرية|شهريا|شهري|كل شهر|هي|تساوي))?\s*[:=]?\s*(.+)/,
  );
  const energy = t.match(
    /(?:استهلك|استهلاكي|استهلاك)(?:\s+(?:الشهري|اليومي|شهريا|شهري|يوميا|يومي|كل شهر|كل يوم|هو|هي))?\s*[:=]?\s*(.+)/,
  );
  const diesel =
    /ديزل|لتر/.test(t) &&
    (t.match(/(?:ديزل|لتر)(?:\s+(?:شهريا|يوميا))?\s*[:=]?\s*(.+)/)?.[1] ??
      t.match(/([\d.]+\s*(?:الف)?)(?=\s*لتر)/)?.[1]);
  const source = bill?.[1] ?? (typeof diesel === "string" ? diesel : energy?.[1]);
  const n = source ? statedNumber(source) : consumptionUnderstanding(text).amount;
  if (n !== null) {
    const understood = consumptionUnderstanding(text);
    add("method", bill ? "bill" : diesel ? "diesel" : "kwh");
    if (!bill && !diesel) {
      if (understood.unit) add("unit", understood.unit);
      else if (/شهر/.test(t)) add("unit", "month");
      else if (/يوم/.test(t)) add("unit", "day");
      else if (/بالساعة|بالساعه/.test(t)) add("unit", "hour");
    }
    // Non-month diesel is handled by the contextual extractor, never silently monthly.
    if (!(diesel && /يوم|اسبوع|سنة|ساع|دقيق/.test(t)) && !understood.clarification)
      add("value", diesel ? n : understood.value ?? n);
  }
  if (/نص نهار.*نص ليل|نصف.*نصف|متساوي|بالتساوي/.test(t)) add("night", "50");
  const ratio = t.match(/(30|50|70)\s*%?\s*(?:بالليل|ليلا|ليل)/);
  const day = t.match(/(30|50|70)\s*%?\s*(?:بالنهار|نهارا|نهار)/);
  if (ratio) add("night", ratio[1]!);
  else if (day) add("night", String(100 - Number(day[1])));
  const load = t.match(
    /(?:حمل الذروة|حمل.*?الذروة|اقصي حمل|اقصى حمل|الحمل)(?:\s+(?:هو|عندي|التشغيلي))?\s*[:=]?\s*(\d+(?:\.\d+)?)/,
  );
  if (load) add("load", Number(load[1]));
  if (/بدون اضافات|لا اريد اضافات|بلا اضافات/.test(t)) add("extras", {});
  if (/هاي فولت|جهد عالي|\bhv\b/i.test(t)) add("voltage", "hv");
  else if (/لو فولت|جهد منخفض|\blv\b/i.test(t)) add("voltage", "lv");
  if (/^\d+(?:\.\d+)?$/.test(t) && ["value", "load"].includes(step)) add(step, Number(t));
  return facts;
}
export function inferQuoteSystem(facts: QuoteFact[], context: QuoteContext): "res" | "com" | null {
  const method = facts.find((f) => f.step === "method")?.value;
  if (method === "kwh" || method === "diesel") return "com";
  const value = Number(facts.find((f) => f.step === "value")?.value);
  if (method !== "bill" || !(value > 0)) return null;
  const max = Math.max(...context.formulas.resRanges.flat());
  return value <= max * context.formulas.days * context.price ? "res" : "com";
}
const AUTO_EQUIPMENT = new Set([
  "inverter-brand",
  "inverter",
  "preset-inverter",
  "preset-phase",
  "battery",
  "storage-group",
  "storage",
]);
/** Prefer the first suitable canonical recommendation, never an arbitrary product or AI calculation. */
export function advanceSmartQuote(state: QuoteState, facts: QuoteFact[], context: QuoteContext) {
  let { result, remaining } = advanceQuote(state, facts, context);
  const automatic: string[] = [];
  for (let i = 0; i < 40 && !result.step.terminal && !result.error; i++) {
    const step = result.step;
    // Explicit invalid preference must be clarified, not replaced automatically.
    if (remaining.some((f) => f.step === step.id)) break;
    let value: AnswerValue | undefined;
    if (step.id === "inverter-mode") {
      value = result.type === "com" || facts.some((f) => f.step === "load") ? "load" : "pick";
    } else if (AUTO_EQUIPMENT.has(step.id)) value = step.options.find((o) => !o.disabled)?.id;
    if (value === undefined || !step.options.some((o) => o.id === value && !o.disabled)) break;
    automatic.push(step.id);
    const next = advanceQuote(result.state, [{ step: step.id, value }, ...remaining], context);
    result = next.result;
    remaining = next.remaining;
  }
  return { result, remaining, automatic };
}
/** Replays explicit facts so only dependent/invalid decisions are replaced after a correction. */
export function reconcileQuoteFacts(
  state: QuoteState,
  pending: QuoteFact[],
  incoming: QuoteFact[],
  automatic: string[],
  inferredSystem: boolean,
  context: QuoteContext,
) {
  const previous = [...state.answers, ...pending].filter(
    (f) => !automatic.includes(f.step) && !(inferredSystem && f.step === "system"),
  );
  let facts = [...previous.filter((f) => !incoming.some((n) => n.step === f.step)), ...incoming];
  const method = facts.find((f) => f.step === "method")?.value;
  if (method && method !== "kwh")
    facts = facts.filter((f) => f.step !== "unit" && f.step !== "value-hours");
  const explicit = facts.find((f) => f.step === "system");
  const inferred = !explicit && inferQuoteSystem(facts, context);
  if (inferred) facts.unshift({ step: "system", value: inferred });
  return { facts, inferredSystem: !!inferred };
}
export const STUDY_CONTACT = "967785588400";
export const studyWhatsAppLink = (code: string) =>
  `https://wa.me/${STUDY_CONTACT}?text=${encodeURIComponent(`السلام عليكم، أرجو تجهيز دراسة المنظومة والمخطط الفني للرمز: ${code}`)}`;
export const studyDue = (receivedAt: number) => new Date(receivedAt + 5 * 60_000).toISOString();
