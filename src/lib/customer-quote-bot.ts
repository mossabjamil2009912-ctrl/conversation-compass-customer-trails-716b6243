import { z } from "zod";
import {
  quoteStateSchema,
  type QuoteResult,
  type QuoteRequest,
  type QuoteStep,
  type AnswerValue,
} from "./customer-quote-engine";
export const botQuoteSchema = z.object({
  phone: z.string().max(30).optional(),
  name: z.string().max(120).optional(),
  inboundId: z.string().max(200).optional(),
  state: quoteStateSchema.default({ answers: [] }),
  input: z.string().max(2000).default(""),
  draft: z.record(z.string().max(80), z.number().int().min(0).max(1)).default({}),
});
export type BotQuoteInput = z.infer<typeof botQuoteSchema>;
export const normalizeBotInput = (text: string) =>
  text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, ".")
    .trim();
export async function botQuoteTurn(
  input: BotQuoteInput,
  run: (request: QuoteRequest) => Promise<QuoteResult>,
) {
  const text = normalizeBotInput(input.input);
  const action =
    text === "back_step" || text === "00" || text === "العودة خطوة" || text === "رجوع"
      ? "back"
      : text === "reset"
        ? "reset"
        : "refresh";
  let result = await run({ state: input.state, action });
  let draft =
    action === "refresh"
      ? Object.fromEntries(
          Object.entries(input.draft).filter(([k]) =>
            result.step.options.some((o) => o.id === k && k !== "continue"),
          ),
        )
      : {};
  if (action !== "refresh" || !text) return { ...result, draft, selectedAction: "" };
  const step = result.step;
  const picked =
    step.options.find(
      (o) => `cq:${step.id}:${o.id}` === text || o.id === text || o.label === text,
    ) ?? (/^\d+$/.test(text) ? step.options[Number(text) - 1] : undefined);
  if (step.terminal && picked?.id === "reset")
    return {
      ...(await run({ state: result.state, action: "reset" })),
      draft: {},
      selectedAction: "",
    };
  if (step.terminal)
    return {
      ...result,
      draft,
      selectedAction: picked?.id ?? "",
      ...(!picked ? { error: "اختر أحد الخيارات المتاحة" } : {}),
    };
  let value: AnswerValue | undefined;
  if (step.multi) {
    const bundle = step.id === "extras" ? text.match(/^cq:extras:bundle:((?:lp|grid|mount)(?:\+(?:lp|grid|mount))*)$/) : null;
    if (bundle) {
      const ids = bundle[1]!.split("+");
      if (ids.some(id => !step.options.some(o => o.id === id)))
        return { ...result, draft, selectedAction: "", error: "اختر أحد الخيارات المتاحة" };
      value = Object.fromEntries(ids.map(id => [id, 1]));
    } else if (text === "cq:extras:none") value = {};
    else if (picked?.id === "continue" || text === "متابعة") value = draft;
    else if (picked) {
      draft = { ...draft, [picked.id]: draft[picked.id] ? 0 : 1 };
      return { ...result, draft, selectedAction: "" };
    }
  } else if (step.fields.length === 1) value = Number(text);
  else if (step.fields.length > 1) {
    const parts = text.split(/[,،\n]/).map((x) => x.trim());
    value = Object.fromEntries(
      step.fields.map((f, i) => [
        f.id,
        f.id === "periods" ? parts.slice(i).join(",") : (parts[i] ?? (f.optional ? 0 : "")),
      ]),
    );
  } else if (picked) value = picked.id;
  if (value === undefined)
    return { ...result, draft, selectedAction: "", error: "اختر أحد الخيارات المتاحة" };
  result = await run({ state: result.state, action: "answer", value });
  return { ...result, draft: result.error ? draft : {}, selectedAction: "" };
}

/** Only offer combinations of items the quote engine actually allows. */
export function extrasChoices(step: QuoteStep) {
  const names: Record<string, string> = { lp: "مانعات الصواعق", grid: "لوحة توزيع", mount: "قواعد الألواح" };
  const ids = ["lp", "grid", "mount"].filter(id => step.options.some(o => o.id === id));
  const choices = ids.map(id => ({ id: `bundle:${id}`, label: names[id]!, description: "صنف اختياري — يضاف حسب رغبتك" }));
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = ids[i]!, b = ids[j]!;
    choices.push({ id: `bundle:${a}+${b}`, label: [a === "lp" ? "صواعق" : names[a], b === "mount" ? "قواعد ألواح" : names[b]].join(" + "), description: "صنفان اختياريان — يضافان معاً" });
  }
  if (ids.length === 3) choices.push({ id: "bundle:lp+grid+mount", label: "جميع البنود", description: "الصواعق ولوحة التوزيع وقواعد الألواح — أصناف اختيارية" });
  choices.push({ id: "none", label: "متابعة بدون إضافات", description: "تجاوز جميع الأصناف الاختيارية" });
  return choices;
}

/** Preserve full labels; extras use short titles with the original label in the description. */
export function quoteWhatsApp(
  step: QuoteStep,
  phone: string,
  draft: Record<string, number> = {},
  error = "",
) {
  const extraTitles: Record<string, string> = {
    lp: "مانعات الصواعق",
    grid: "لوحة المولد أو الشبكة",
    mount: "قواعد الألواح",
    continue: "متابعة لعرض السعر",
  };
  const source = step.id === "extras" ? extrasChoices(step) : step.options;
  const options = source.map((o) => ({
    ...o,
    label: (step.multi && draft[o.id] ? "✓ " : "") +
      (step.id === "extras" ? (extraTitles[o.id] ?? o.label) : o.label),
    ...(step.id === "extras" ? {
      description: o.description ?? "صنف اختياري",
    } : {}),
  }));
  const back = step.id !== "system";
  const body = [error, step.title, step.description,
    step.id === "extras" ? "هذه أصناف اختيارية. اختر الصنف أو المجموعة المطلوبة بنقرة واحدة، أو تابع بدون إضافات." : "",
  ].filter(Boolean).join("\n\n");
  const envelope = { messaging_product: "whatsapp", recipient_type: "individual", to: phone };
  const all = [
    ...options.map((o) => ({
      id: `cq:${step.id}:${o.id}`,
      title: o.label,
      description: o.description ?? "",
    })),
    ...(back ? [{ id: "back_step", title: "→ رجوع", description: "" }] : []),
  ];
  if (
    !step.fields.length &&
    all.length > 0 &&
    all.length <= 3 &&
    all.every((o) => o.title.length <= 20) &&
    body.length <= 1024
  )
    return {
      ...envelope,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: body },
        action: {
          buttons: all.map((o) => ({ type: "reply", reply: { id: o.id, title: o.title } })),
        },
      },
    };
  if (
    !step.fields.length &&
    all.length > 0 &&
    all.length <= 10 &&
    all.every((o) => o.title.length <= 24 && o.description.length <= 72) &&
    body.length <= 1024
  )
    return {
      ...envelope,
      type: "interactive",
      interactive: {
        type: "list",
        body: { text: body },
        action: {
          button: "الخيارات",
          sections: [
            {
              title: "الخيارات",
              rows: all.map((o) => ({
                id: o.id,
                title: o.title,
                ...(o.description ? { description: o.description } : {}),
              })),
            },
          ],
        },
      },
    };
  const fields =
    step.fields.length === 1
      ? `أدخل ${step.fields[0]?.label ?? "المبلغ المطلوب"}.`
      : step.fields.length
        ? `أرسل القيم بالترتيب، وافصل بينها بفاصلة:\n${step.fields.map((f, i) => `${i + 1} — ${f.label}${f.optional ? " (اختياري)" : ""}`).join("\n")}`
        : "";
  const text = [
    body,
    fields,
    ...options.map((o, i) => `${i + 1} — ${o.label}${o.description ? `\n${o.description}` : ""}`),
    step.multi ? "اختر رقماً لتفعيل البند أو إلغائه، ثم اختر متابعة." : "",
    back ? "للعودة للخطوة السابقة أرسل: رجوع" : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return { ...envelope, type: "text", text: { body: text, preview_url: false } };
}
