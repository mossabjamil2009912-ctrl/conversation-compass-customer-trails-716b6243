import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  session: vi.fn(),
  clear: vi.fn(),
  update: vi.fn(),
}));
vi.mock("@/lib/db.server", () => ({ supabaseAdmin: { rpc: m.rpc, from: m.from } }));
vi.mock("@/lib/actes-cloud.server", () => ({
  cloudSession: m.session,
  verificationHash: () => "a".repeat(64),
}));
import { requestCloudVerification } from "@/lib/cloud-verification.server";
describe("linked-phone SMS protection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("QUICKCONNECT_API_KEY", "test-only");
    vi.stubEnv("ACTES_CLOUD_SESSION_SECRET", "test-only");
    m.session.mockResolvedValue({ id: "browser-session", clear: m.clear, update: m.update });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('{"success":true}')));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it.each(["unlinked", "cooldown", "limited", "invalid"])(
    "does not send or grant access for %s",
    async (status) => {
      m.rpc.mockResolvedValue({ data: status, error: null });
      expect((await requestCloudVerification("+967773590979")).ready).toBe(false);
      expect(fetch).not.toHaveBeenCalled();
      expect(m.update).not.toHaveBeenCalled();
    },
  );
  it("fails closed when reserving a send fails", async () => {
    m.rpc.mockResolvedValue({ data: null, error: { message: "failure" } });
    await expect(requestCloudVerification("+967773590979")).rejects.toThrow("تعذر طلب");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("sends a reserved code but stores only a challenge, not identity", async () => {
    m.rpc.mockResolvedValue({ data: "reserved", error: null });
    expect((await requestCloudVerification("+967773590979")).ready).toBe(true);
    expect(m.rpc).toHaveBeenCalledWith(
      "reserve_cloud_verification",
      expect.objectContaining({
        p_phone: "967773590979",
        p_requester: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    );
    expect(fetch).toHaveBeenCalledOnce();
    expect(m.clear).toHaveBeenCalledOnce();
    expect(m.update).toHaveBeenCalledWith({ challengeId: expect.any(String) });
  });
  it("invalidates the reserved code on provider rejection", async () => {
    m.rpc.mockResolvedValue({ data: "reserved", error: null });
    vi.mocked(fetch).mockResolvedValue(new Response('{"success":false}'));
    const eq = vi.fn().mockResolvedValue({ error: null });
    const update = vi.fn().mockReturnValue({ eq });
    m.from.mockReturnValue({ update });
    await expect(requestCloudVerification("+967773590979")).rejects.toThrow("تعذر إرسال");
    expect(eq).toHaveBeenCalledWith("id", expect.any(String));
    expect(m.update).not.toHaveBeenCalled();
  });
});
