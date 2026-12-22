import { afterEach, describe, expect, it, vi } from "vitest";
import { officePrintFetch } from "@/lib/office-print.server";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("standalone office print destination", () => {
  it("sends only to the approved office webhook with shared authentication and no gateway credentials", async () => {
    vi.stubEnv("BOT_INGEST_SECRET", "test-shared-secret");
    vi.stubEnv("LOVABLE_API_KEY", "must-not-be-forwarded");
    vi.stubEnv("N8N_API_KEY", "must-not-be-forwarded");
    const send = vi.fn().mockResolvedValue(Response.json({ submitted: true }));
    vi.stubGlobal("fetch", send);
    const body = new FormData();
    await officePrintFetch(body);
    expect(send).toHaveBeenCalledOnce();
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe("https://n8n.srv1994780.hstgr.cloud/webhook/actes-office-print");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(body);
    expect(init.headers).toEqual({ "x-bot-secret": "test-shared-secret" });
    expect(init.redirect).toBe("manual");
  });
  it.each([301, 302, 303, 307, 308])("rejects redirect status %i without forwarding the file or secret", async (status) => {
    vi.stubEnv("BOT_INGEST_SECRET", "test-shared-secret");
    const send = vi.fn().mockResolvedValue(new Response(null, {
      status,
      headers: { Location: "https://unapproved.example/print" },
    }));
    vi.stubGlobal("fetch", send);
    await expect(officePrintFetch(new FormData())).rejects.toThrow("عنوان آخر");
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0]?.[1].redirect).toBe("manual");
  });
  it("does not send a file without shared authentication", async () => {
    vi.stubEnv("BOT_INGEST_SECRET", "");
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    await expect(officePrintFetch(new FormData())).rejects.toThrow("لم يكتمل ربط");
    expect(send).not.toHaveBeenCalled();
  });
  it("does not retry ambiguous network failures", async () => {
    vi.stubEnv("BOT_INGEST_SECRET", "test-shared-secret");
    const send = vi.fn().mockRejectedValue(new Error("network failed"));
    vi.stubGlobal("fetch", send);
    await expect(officePrintFetch(new FormData())).rejects.toThrow("قبل إعادة المحاولة");
    expect(send).toHaveBeenCalledOnce();
  });
});