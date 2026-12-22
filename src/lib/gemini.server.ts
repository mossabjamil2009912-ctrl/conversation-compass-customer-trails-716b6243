import { ApiError, GoogleGenAI } from "@google/genai";
import { encodeSearchEvidence, safeSearchUri } from "./assistant-search";

export class AiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function aiFailureMessage(status: number): string {
  if (status === 402) return "رصيد Google Gemini غير كافٍ؛ راجع الفوترة في Google.";
  if (status === 401 || status === 403) return "تعذر استخدام مفتاح Google Gemini؛ راجع صلاحيات المفتاح وإتاحة الخدمة.";
  if (status === 429) return "وصلت إلى حد الاستخدام لدى Google Gemini؛ حاول لاحقاً أو راجع حصتك في Google.";
  if (status === 503) return "خدمة Google Gemini غير متاحة حالياً؛ حاول لاحقاً. لم يُستخدم رصيد Lovable بدلاً منها.";
  return "عذراً، تعذر إكمال الإجابة. حاول مرة أخرى.";
}

/** Only the owner's key; retry 503 once on another Gemini model before emitting text. */
export async function* streamGemini(opts: {
  instructions: string;
  messages: { role: "user" | "assistant"; content: string }[];
  schema?: { name: string; schema: Record<string, unknown> };
  webSearch?: boolean;
}): AsyncGenerator<string> {
  const apiKey = process.env["GOOGLE_API_KEY"];
  if (!apiKey) throw new AiError(401, aiFailureMessage(401));
  const searching = opts.webSearch === true && !opts.schema;
  const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: searching ? 45000 : 20000, retryOptions: { attempts: 1 } } });
  const models = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
  for (const [attempt, model] of models.entries()) {
    let received = false;
    const sources = new Map<string, { uri: string; title: string }>();
    let suggestions = "";
    try {
    const stream = await ai.models.generateContentStream({
      model,
      contents: opts.messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      config: {
        automaticContinuation: false,
        systemInstruction: opts.instructions,
        ...(searching ? { tools: [{ googleSearch: {} }] } : {}),
        ...(opts.schema ? { responseMimeType: "application/json", responseJsonSchema: opts.schema.schema } : {}),
      },
    });
    for await (const chunk of stream) {
      if (chunk.text) { received = true; yield chunk.text; }
      if (searching) for (const candidate of chunk.candidates ?? []) {
        const metadata = candidate.groundingMetadata;
        for (const item of metadata?.groundingChunks ?? []) {
          const uri = item.web?.uri ? safeSearchUri(item.web.uri) : null;
          if (uri && sources.size < 12) sources.set(uri, { uri, title: item.web?.title?.slice(0, 200) || "المصدر" });
        }
        if (metadata?.searchEntryPoint?.renderedContent) suggestions = metadata.searchEntryPoint.renderedContent.slice(0, 100000);
      }
    }
    if (!received) throw new AiError(502, "لم تصل إجابة من Google Gemini؛ حاول بسؤال آخر.");
    if (sources.size || suggestions) yield encodeSearchEvidence({ sources: [...sources.values()], suggestions });
    return;
  } catch (error) {
    if (error instanceof AiError) throw error;
    const status = error instanceof ApiError ? error.status : 502;
    console.error("Gemini generation failed", model, status);
    if (status === 503 && !received && attempt === 0) continue;
    throw new AiError(status, aiFailureMessage(status));
  }
  }
}