import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ generate: vi.fn(), client: vi.fn() }));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class { constructor(options: unknown) { mock.client(options); } models = { generateContentStream: mock.generate }; },
  ApiError: class extends Error { status: number; constructor(o: { status: number; message: string }) { super(o.message); this.status = o.status; } },
  ThinkingLevel: { LOW: "LOW" },
}));
import { ApiError } from "@google/genai";
import { AiError, streamGemini } from "@/lib/gemini.server";
import { askAI } from "@/lib/ai.server";
import { splitSearchAnswer } from "@/lib/assistant-search";

beforeEach(() => { vi.stubEnv("GOOGLE_API_KEY", "test-only-credential"); mock.generate.mockReset(); mock.client.mockReset(); });
afterEach(() => vi.unstubAllEnvs());
describe("owner's Gemini connection", () => {
  it("enables Google search only for unstructured research and streams real evidence", async () => {
    mock.generate.mockResolvedValue((async function* () {
      yield { text: "موثقة", candidates: [{ groundingMetadata: {
        groundingChunks: [{ web: { uri: "https://manufacturer.example/spec", title: "Manufacturer" } }, { web: { uri: "javascript:alert(1)", title: "unsafe" } }],
        searchEntryPoint: { renderedContent: "<div>Google suggestions</div>" },
      } }] };
    })());
    let text = "";
    for await (const part of streamGemini({ instructions: "research", messages: [{ role: "user", content: "specifications" }], webSearch: true })) text += part;
    expect(mock.generate.mock.calls[0]?.[0].config.tools).toEqual([{ googleSearch: {} }]);
    expect(splitSearchAnswer(text)).toEqual({ text: "موثقة", evidence: { sources: [{ uri: "https://manufacturer.example/spec", title: "Manufacturer" }], suggestions: "<div>Google suggestions</div>" } });
  });
  it("never enables search for quote extraction even if requested", async () => {
    mock.generate.mockResolvedValue((async function* () { yield { text: '{}' }; })());
    for await (const _ of streamGemini({ instructions: "extract", messages: [], schema: { name: "extract", schema: { type: "object" } }, webSearch: true })) { /* drain */ }
    expect(mock.generate.mock.calls[0]?.[0].config.tools).toBeUndefined();
  });
  it("streams through the owner's key and preserves conversation roles", async () => {
    mock.generate.mockResolvedValue((async function* () { yield { text: "إجابة " }; yield { text: "مباشرة" }; })());
    let result = "";
    for await (const text of streamGemini({ instructions: "rules", messages: [{ role: "assistant", content: "previous" }, { role: "user", content: "question" }] })) result += text;
    expect(result).toBe("إجابة مباشرة");
    expect(mock.client).toHaveBeenCalledWith({ apiKey: "test-only-credential", httpOptions: { timeout: 20000, retryOptions: { attempts: 1 } } });
    expect(mock.generate).toHaveBeenCalledWith(expect.objectContaining({ model: "gemini-3.5-flash-lite", contents: [{ role: "model", parts: [{ text: "previous" }] }, { role: "user", parts: [{ text: "question" }] }] }));
  });
  it("preserves structured extraction schema", async () => {
    mock.generate.mockResolvedValue((async function* () { yield { text: '{"intent":"product"}' }; })());
    const schema = { type: "object", properties: { intent: { type: "string" } } };
    expect(await askAI({ instructions: "extract", input: "question", schema: { name: "intent", schema } })).toBe('{"intent":"product"}');
    expect(mock.generate.mock.calls[0]?.[0].config).toMatchObject({ responseMimeType: "application/json", responseJsonSchema: schema });
  });
  it.each([402, 403, 429])("preserves provider status %s without fallback or replay", async (status) => {
    mock.generate.mockRejectedValue(new ApiError({ status, message: "provider failure" }));
    const consume = async () => { for await (const _ of streamGemini({ instructions: "rules", messages: [{ role: "user", content: "question" }] })) { /* drain */ } };
    await expect(consume()).rejects.toMatchObject({ status });
    expect(mock.generate).toHaveBeenCalledTimes(1);
  });
  it("recovers from 503 once using another Gemini model with the same owner key", async () => {
    mock.generate.mockRejectedValueOnce(new ApiError({ status: 503, message: "busy" }))
      .mockResolvedValueOnce((async function* () { yield { text: "نجح" }; })());
    expect(await askAI({ instructions: "rules", input: "question" })).toBe("نجح");
    expect(mock.generate).toHaveBeenCalledTimes(2);
    expect(mock.generate.mock.calls[1]?.[0]).toMatchObject({ model: "gemini-3.1-flash-lite" });
    expect(mock.client).toHaveBeenCalledTimes(1);
  });
  it("stops after two busy models rather than retrying indefinitely", async () => {
    mock.generate.mockRejectedValue(new ApiError({ status: 503, message: "busy" }));
    await expect(askAI({ instructions: "rules", input: "question" })).rejects.toMatchObject({ status: 503 });
    expect(mock.generate).toHaveBeenCalledTimes(2);
  });
  it("never replays a partial answer after 503", async () => {
    mock.generate.mockResolvedValue((async function* () { yield { text: "partial" }; throw new ApiError({ status: 503, message: "busy" }); })());
    await expect(askAI({ instructions: "rules", input: "question" })).rejects.toMatchObject({ status: 503 });
    expect(mock.generate).toHaveBeenCalledTimes(1);
  });
  it("fails safely when the key is missing rather than spending workspace credits", async () => {
    vi.stubEnv("GOOGLE_API_KEY", "");
    await expect(askAI({ instructions: "rules", input: "question" })).rejects.toBeInstanceOf(AiError);
    expect(mock.generate).not.toHaveBeenCalled();
  });
  it("surfaces terminal streaming errors rather than accepting partial extraction", async () => {
    mock.generate.mockResolvedValue((async function* () { yield { text: "partial" }; throw new ApiError({ status: 429, message: "limited" }); })());
    await expect(askAI({ instructions: "rules", input: "question" })).rejects.toMatchObject({ status: 429 });
  });
});