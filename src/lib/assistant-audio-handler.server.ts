import { AiError } from "./gemini.server";
import { MAX_RECORDING_BYTES, speechRequestSchema } from "./assistant-audio";
import { generateAssistantSpeech, transcribeRecording } from "./assistant-audio.server";

/** App-owned endpoints: browser same-origin requests only; never read private application data. */
export async function handleAssistantAudio(request: Request, kind: "speech" | "transcribe") {
  if (request.headers.get("origin") !== new URL(request.url).origin ||
      request.headers.get("sec-fetch-site") !== "same-origin") return new Response("Forbidden", { status: 403 });
  const maximum = kind === "speech" ? 5000 : MAX_RECORDING_BYTES + 4096;
  if (Number(request.headers.get("content-length") ?? 0) > maximum) return new Response("Too large", { status: 413 });
  try {
    // Bound real bytes even when Content-Length is absent or misleading.
    const reader = request.body?.getReader();
    if (!reader) return new Response("Empty", { status: 400 });
    const chunks: Uint8Array[] = [];
    let length = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break;
      length += value.byteLength; if (length > maximum) { await reader.cancel(); return new Response("Too large", { status: 413 }); } chunks.push(value);
    }
    const bytes = new Uint8Array(length); let at = 0;
    for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.byteLength; }
    if (kind === "speech") {
      const input = speechRequestSchema.safeParse(JSON.parse(new TextDecoder().decode(bytes)));
      if (!input.success) return Response.json({ error: "نص الصوت غير صالح." }, { status: 400 });
      const audio = await generateAssistantSpeech(input.data.text);
      return new Response(audio as BodyInit, { headers: { "content-type": "audio/wav", "cache-control": "private, no-store" } });
    }
    const duration = Number(request.headers.get("x-recording-seconds"));
    if (!Number.isFinite(duration) || duration <= 0 || duration > 90) return Response.json({ error: "مدة التسجيل غير صالحة." }, { status: 400 });
    const file = new File([bytes], "question", { type: request.headers.get("content-type") ?? "" });
    return Response.json(await transcribeRecording(file), { headers: { "cache-control": "private, no-store" } });
  } catch (e) {
    return Response.json({ error: e instanceof AiError ? e.message : "تعذر إكمال طلب الصوت؛ النص متاح." }, { status: e instanceof AiError ? e.status : 400, headers: { "cache-control": "private, no-store" } });
  }
}
