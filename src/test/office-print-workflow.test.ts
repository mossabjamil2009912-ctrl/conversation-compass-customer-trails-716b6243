import { describe, expect, it } from "vitest";
import workflow from "../../n8n/actes-office-print.json";

describe("office print workflow", () => {
  it("sends only to the owner's fixed Epson printer, never a supplied recipient", () => {
    const email = workflow.nodes.find((node) => node.type === "n8n-nodes-base.emailSend");
    expect(email?.parameters.toEmail).toBe("enm27148t0prc6@print.epsonconnect.com");
  });
  it("requires header authentication before accepting a print file", () => {
    const webhook = workflow.nodes.find((node) => node.type === "n8n-nodes-base.webhook");
    expect(webhook?.parameters.authentication).toBe("headerAuth");
    expect(webhook?.credentials?.httpHeaderAuth?.id).toBe("h20ezMRdl1dibtGL");
  });
  it("rejects non-PDF and oversized input without fetching a caller-supplied URL", async () => {
    const node = workflow.nodes.find((entry) => entry.name === "التحقق من PDF");
    const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
    const run = new AsyncFunction("$input", node!.parameters.jsCode);
    const item = { json: { url: "https://untrusted.invalid/file" }, binary: { data: {} } };
    const invoke = (bytes: Buffer) => run.call({ helpers: { getBinaryDataBuffer: async () => bytes } }, { all: () => [item] });
    await expect(invoke(Buffer.from("not a PDF"))).rejects.toThrow("Invalid PDF");
    const oversized = Buffer.alloc(15 * 1024 * 1024 + 1);
    oversized.write("%PDF-");
    await expect(invoke(oversized)).rejects.toThrow("Invalid PDF");
    const valid = Buffer.alloc(100);
    valid.write("%PDF-");
    const result = await invoke(valid);
    expect(result[0].json).toEqual({});
    expect(result[0].binary.data.fileName).toBe("ACTES-document.pdf");
  });
  it("does not report physical printing merely on email submission", async () => {
    const node = workflow.nodes.find((entry) => entry.name === "تأكيد إرسال البريد فقط");
    const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
    const result = await new AsyncFunction(node!.parameters.jsCode)();
    expect(result[0].json).toMatchObject({ submitted: true, printed: false });
  });
});