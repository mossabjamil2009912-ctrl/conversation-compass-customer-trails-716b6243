import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  identity: vi.fn(),
  system: vi.fn(),
  session: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  password: vi.fn(),
  request: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    handler: (handler: () => unknown) => handler,
    inputValidator: (validate: (d: unknown) => unknown) => ({
      handler: (handler: (a: { data: unknown }) => unknown) => (a: { data: unknown }) =>
        handler({ data: validate(a.data) }),
    }),
  }),
}));
vi.mock("@/lib/actes-cloud.server", () => ({
  cloudIdentity: m.identity,
  cloudSystem: m.system,
  cloudSession: m.session,
  verificationHash: (id: string, code: string) => `${id}:${code}`,
}));
vi.mock("@/lib/db.server", () => ({ supabaseAdmin: { rpc: m.rpc, from: m.from } }));
vi.mock("@/lib/customer-link.server", () => ({ validCustomerSettingsPassword: m.password }));
vi.mock("@/lib/cloud-verification.server", () => ({ requestCloudVerification: m.request }));
import {
  cloudHome,
  cloudSupportSend,
  cloudVerify,
  cloudRequestVerification,
  cloudTestVerification,
} from "@/lib/actes-cloud.functions";
describe("Cloud server authorization", () => {
  beforeEach(() => vi.clearAllMocks());
  it("requests a code without granting identity from a typed phone", async () => {
    m.request.mockResolvedValue({ ready: true, message: "sent" });
    const r = await cloudRequestVerification({ data: { phone: "773590979" } });
    expect(r.ready).toBe(true);
    expect(m.request).toHaveBeenCalledWith("+967773590979");
    expect(m.session).not.toHaveBeenCalled();
  });
  it("requires verified identity before reading stations", async () => {
    m.identity.mockRejectedValue(new Error("تحقق أولاً"));
    await expect(cloudHome()).rejects.toThrow("تحقق");
    expect(m.from).not.toHaveBeenCalled();
  });
  it("rejects support for another station before storing a message", async () => {
    m.system.mockRejectedValue(new Error("غير مصرح"));
    await expect(
      cloudSupportSend({
        data: {
          systemId: "667af24a-6de6-4916-88fc-b1447798adec",
          requestId: "7788041b-b0e9-4cd7-beb1-ab35019a5abc",
          text: "test",
        },
      }),
    ).rejects.toThrow("غير مصرح");
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it("passes the verified phone and stable request id to the transactional message writer", async () => {
    m.system.mockResolvedValue({ db: { rpc: m.rpc }, phone: "967773590979" });
    m.rpc.mockResolvedValue({ error: null });
    const input = {
      systemId: "667af24a-6de6-4916-88fc-b1447798adec",
      requestId: "7788041b-b0e9-4cd7-beb1-ab35019a5abc",
      text: "test",
    };
    await cloudSupportSend({ data: input });
    expect(m.rpc).toHaveBeenCalledWith("send_cloud_support", {
      p_id: input.requestId,
      p_phone: "967773590979",
      p_system: input.systemId,
      p_text: "test",
    });
  });
  it("does not establish a session for expired, used or wrong codes", async () => {
    const update = vi.fn();
    m.session.mockResolvedValue({ data: { challengeId: "request-a" }, update, clear: vi.fn() });
    m.rpc.mockResolvedValue({ data: null, error: null });
    vi.stubEnv("ACTES_CLOUD_SESSION_SECRET", "test-only");
    await expect(cloudVerify({ data: { code: "123456" } })).rejects.toThrow("رمز غير صحيح");
    expect(update).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });
  it("sets identity only from the atomically consumed server challenge", async () => {
    const update = vi.fn(),
      clear = vi.fn();
    m.session.mockResolvedValue({ data: { challengeId: "request-a" }, update, clear });
    m.rpc.mockResolvedValue({ data: "+967773590979", error: null });
    vi.stubEnv("ACTES_CLOUD_SESSION_SECRET", "test-only");
    await cloudVerify({ data: { code: "123456" } });
    expect(clear).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ phone: "967773590979" }));
    vi.unstubAllEnvs();
  });
  it("keeps the experimental SMS sender staff-only", async () => {
    m.password.mockReturnValue(false);
    await expect(
      cloudTestVerification({ data: { pw: "wrong", phone: "773590979" } }),
    ).rejects.toThrow("غير مصرح");
    expect(m.session).not.toHaveBeenCalled();
  });
});
