import { File as NodeFile } from "node:buffer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ generate: vi.fn(), get: vi.fn(), stream: vi.fn(), client: vi.fn() }));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class { constructor(options: unknown) { mock.client(options); } models = { get: mock.get, generateContent: mock.generate, generateContentStream: mock.stream }; },
  ApiError: class extends Error { status: number; constructor(o: { status: number; message: string }) { super(o.message); this.status = o.status; } },
}));
import { ApiError } from "@google/genai";
import { generateAssistantSpeech, transcribeRecording, pcmWav, SPEECH_MODEL } from "@/lib/assistant-audio.server";
import { handleAssistantAudio } from "@/lib/assistant-audio-handler.server";

beforeEach(() => { vi.stubGlobal("File", NodeFile); vi.stubEnv("GOOGLE_API_KEY", "test-key"); Object.values(mock).forEach((fn) => fn.mockReset()); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("owner-only audio provider", () => {
  it("does not invoke unavailable speech models or use a gateway fallback", async () => { mock.get.mockRejectedValue(new ApiError({ status: 404, message: "not found" })); await expect(generateAssistantSpeech("جواب")).rejects.toMatchObject({ status: 503 }); expect(mock.generate).not.toHaveBeenCalled(); expect(mock.get).toHaveBeenCalledWith({ model: SPEECH_MODEL }); });
  it("generates speech using only the owner key and wraps PCM correctly", async () => {
    mock.get.mockResolvedValue({ supportedActions: ["generateContent"] }); mock.generate.mockResolvedValue({ candidates: [{ content: { parts: [{ inlineData: { data: "AQACAA==", mimeType: "audio/l16;rate=24000" } }] } }] });
    const wav = await generateAssistantSpeech("20 كيلوواط F018"); expect(new TextDecoder().decode(wav.slice(0, 4))).toBe("RIFF");
    expect(wav.length).toBe(48); expect(new DataView(wav.buffer).getUint32(24, true)).toBe(24000);
    expect(mock.client).toHaveBeenCalledWith({ apiKey: "test-key", httpOptions: { retryOptions: { attempts: 1 } } });
  });
  it.each([403, 429])("does not replay Google audio failure %s", async (status) => {
    mock.get.mockResolvedValue({ supportedActions: ["generateContent"] }); mock.generate.mockRejectedValue(new ApiError({ status, message: "denied" }));
    await expect(generateAssistantSpeech("سؤال")).rejects.toMatchObject({ status }); expect(mock.generate).toHaveBeenCalledOnce();
  });
  it("preserves spoken text and uncertainty before quote processing", async () => {
    mock.stream.mockResolvedValue((async function* () { yield { text: '{"text":"فاتورتي ثلاثين ألف في خمسة عشر يوم F018","unclear":true}' }; })());
    const file = new File([new Uint8Array(2048)], "question.webm", { type: "audio/webm" });
    expect(await transcribeRecording(file)).toEqual({ text: "فاتورتي ثلاثين ألف في خمسة عشر يوم F018", unclear: true });
    expect(mock.stream.mock.calls[0]?.[0].contents[0].parts[1].inlineData.mimeType).toBe("audio/webm");
  });
  it("rejects unsafe callers and real oversized bytes before calling Google", async () => {
    expect((await handleAssistantAudio(new Request("https://app.example/api/assistant-speech", { method: "POST", body: '{}' }), "speech")).status).toBe(403);
    const request = new Request("https://app.example/api/assistant-speech", { method: "POST", headers: { origin: "https://app.example", "sec-fetch-site": "same-origin" }, body: "x".repeat(5001) });
    expect((await handleAssistantAudio(request, "speech")).status).toBe(413); expect(mock.client).not.toHaveBeenCalled();
  });
  it("validates duration and recording size before uploading", async () => {
    const request = new Request("https://app.example/api/assistant-transcribe", { method: "POST", headers: { origin: "https://app.example", "sec-fetch-site": "same-origin", "content-type": "audio/webm", "x-recording-seconds": "91" }, body: new Uint8Array(2048) });
    expect((await handleAssistantAudio(request, "transcribe")).status).toBe(400); expect(mock.stream).not.toHaveBeenCalled();
  });
  it("fails safely without a key", async () => { vi.stubEnv("GOOGLE_API_KEY", ""); await expect(generateAssistantSpeech("صوت")).rejects.toMatchObject({ status: 401 }); expect(mock.client).not.toHaveBeenCalled(); });
  it("writes the actual PCM size into the WAV header", () => { const wav = pcmWav(new Uint8Array(100)); expect(new DataView(wav.buffer).getUint32(40, true)).toBe(100); });
});
