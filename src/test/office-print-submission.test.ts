import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Blob as NodeBlob } from "node:buffer";
class TestFormData {
  private values = new Map<string, unknown>();
  append(key: string, value: unknown) { this.values.set(key, value); }
  get(key: string) { return this.values.get(key) ?? null; }
}
const fake = vi.hoisted(() => ({
  mode: "admin" as string | undefined,
  send: vi.fn(),
  access: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({
  inputValidator: (validate: (input: FormData) => unknown) => ({
    handler: (handler: (input: { data: unknown }) => unknown) => (input: { data: FormData }) => handler({ data: validate(input.data) }),
  }),
}) }));
vi.mock("@/lib/quote-access.server", () => ({
  quoteSession: async () => ({ data: { mode: fake.mode } }),
  passwordMatches: () => false,
  requireQuoteAccess: fake.access,
}));
vi.mock("@/lib/office-print.server", () => ({ officePrintFetch: fake.send }));
import { sendOfficePrint } from "@/lib/office-print.functions";
function data(bytes = "%PDF-" + " ".repeat(100)) {
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "application/pdf" }), "quote.pdf");
  return form;
}
describe("protected app office-print submission", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  beforeEach(() => {
    vi.stubGlobal("Blob", NodeBlob);
    vi.stubGlobal("FormData", TestFormData);
    fake.mode = "admin";
    fake.send.mockReset().mockResolvedValue(Response.json({ submitted: true, printed: false }));
    fake.access.mockReset().mockRejectedValue(new Error("Unauthorized"));
    vi.stubEnv("BOT_INGEST_SECRET", "test-only-secret");
  });
  it("forwards the PDF through the fixed authenticated n8n webhook and reports submission only", async () => {
    const result = await sendOfficePrint({ data: data() });
    expect(result).toMatchObject({ submitted: true, printed: false });
    expect(fake.send).toHaveBeenCalledOnce();
    const [body] = fake.send.mock.calls[0]!;
    expect(body.get("data").type).toBe("application/pdf");
    expect(body.get("recipient")).toBeNull();
  });
  it("rejects unsigned visitors before contacting n8n", async () => {
    fake.mode = undefined;
    await expect(sendOfficePrint({ data: data() })).rejects.toThrow("مسار المستخدم");
    expect(fake.send).not.toHaveBeenCalled();
  });
  it("rejects an invalid PDF before contacting n8n", async () => {
    await expect(sendOfficePrint({ data: data("not-pdf" + " ".repeat(100)) })).rejects.toThrow("PDF");
    expect(fake.send).not.toHaveBeenCalled();
  });
  it("does not claim success when n8n rejects the print request", async () => {
    fake.send.mockResolvedValue(new Response("Error", { status: 500 }));
    await expect(sendOfficePrint({ data: data() })).rejects.toThrow("لم يتم تأكيد الطباعة");
  });
  it("does not claim submission without the mail workflow confirmation", async () => {
    fake.send.mockResolvedValue(new Response(""));
    await expect(sendOfficePrint({ data: data() })).rejects.toThrow("لم يؤكد بريد الطابعة");
  });
});