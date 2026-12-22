import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
const mock = vi.hoisted(() => ({ stream: vi.fn(), remote: vi.fn() }));
vi.mock("@/lib/gemini.server", () => ({ streamGemini: mock.stream }));
vi.mock("@/lib/catalog-remote.server", () => ({ remoteProductContext: mock.remote }));
import { answerFault, faultConversation, readManufacturerEvidence } from "@/lib/assistant-faults.server";
import { splitSearchAnswer } from "@/lib/assistant-search";
import { faultRequest } from "@/lib/assistant-faults";

const request = faultRequest("Deye SUN-6K-SG04LP1-EU F018", []);
afterEach(() => vi.unstubAllGlobals());
beforeEach(() => { mock.stream.mockReset(); mock.remote.mockReset(); vi.unstubAllGlobals(); });
describe("fault source provider", () => {
  it("handles the missing model without invoking search or quote extraction", async () => {
    expect(await answerFault(faultRequest("كود 23 في سوليس", []))).toContain("ما موديل"); expect(mock.stream).not.toHaveBeenCalled(); expect(mock.remote).not.toHaveBeenCalled();
  });
  it("routes model follow-ups into fault guidance but leaves new quotes alone", () => {
    const first = { role: "user" as const, content: "دايا F18" };
    expect(faultConversation([first, { role: "user", content: "موديل SUN-6K-SG04LP1-EU" }])).toMatchObject({ code: "F18", model: request.model });
    expect(faultConversation([first, { role: "user", content: "اريد عرض سعر لمنزل جديد" }])).toBeNull();
  });
  it("uses literal approved external catalog evidence first, without a web search", async () => {
    mock.remote.mockResolvedValue({ unavailable: false, profiles: [{ title: "TEST MANUAL", catalog_id: "00000000-0000-0000-0000-000000000000" }], pages: [{ title: "TEST MANUAL", page: 12, content: "SUN-6K-SG04LP1-EU F018 TEST CODE ONLY" }] });
    mock.stream.mockImplementation(async function* () { yield JSON.stringify({ model: request.model, code: request.code, conflict: false, source: 0, meaning: "إجابة اختبار وليست معنى كود حقيقي", quote: "F018 TEST CODE ONLY", causes: [] }); });
    const response = splitSearchAnswer(await answerFault(request)); expect(response.text).toContain("صفحة 12"); expect(response.text).toContain("لا تفتح الانفرتر"); expect(response.evidence?.sources[0]?.uri).toContain("catalog-project-compass.lovable.app");
    expect(mock.stream.mock.calls[0]?.[0].webSearch).toBeUndefined();
  });
  it("does not diagnose when search has no verifiable source passage", async () => {
    mock.remote.mockResolvedValue({ unavailable: false, profiles: [], pages: [] });
    mock.stream.mockImplementation(async function* () { yield "unverified text"; });
    expect(await answerFault(request)).toContain("لم أتمكن من توثيق"); expect(mock.stream).toHaveBeenCalledOnce();
    expect(mock.stream.mock.calls[0]?.[0].messages[0].content).toBe("Deye SUN-6K-SG04LP1-EU F018 inverter fault code official user manual");
  });
  it("fetches only official manufacturer sources and rejects redirect to internal/private hosts", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 302, headers: { location: "https://127.0.0.1/private" } })); vi.stubGlobal("fetch", fetcher);
    expect(await readManufacturerEvidence("https://www.deyeinverter.com/manual", request)).toEqual([]); expect(fetcher).toHaveBeenCalledOnce();
    expect(await readManufacturerEvidence("https://evil.example/manual", request)).toEqual([]); expect(fetcher).toHaveBeenCalledOnce();
  });
  it("accepts actual fetched HTML only with exact model and code passages", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("<h1>SUN-6K-SG04LP1-EU</h1><p>F018 TEST ONLY</p>", { headers: { "content-type": "text/html" } })); vi.stubGlobal("fetch", fetcher);
    expect((await readManufacturerEvidence("https://www.deyeinverter.com/manual", request))[0]?.text).toContain("F018");
  });
  it("does not download a manufacturer PDF bigger than the byte limit", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("unused", { headers: { "content-type": "application/pdf", "content-length": String(5*1024*1024) } })); vi.stubGlobal("fetch", fetcher);
    expect(await readManufacturerEvidence("https://www.deyeinverter.com/manual.pdf", request)).toEqual([]);
  });
});
