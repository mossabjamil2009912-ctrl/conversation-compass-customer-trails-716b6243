import { describe, it, expect, vi, beforeEach } from "vitest";
const m = vi.hoisted(() => ({
  session: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  verify: vi.fn(),
  hash: vi.fn(),
  fresh: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: (parse: (d: unknown) => unknown) => ({
      handler: (fn: (arg: { data: unknown }) => unknown) => (arg: { data: unknown }) =>
        fn({ data: parse(arg.data) }),
    }),
  }),
}));
vi.mock("@/lib/actes-cloud.server", () => ({ cloudSession: m.session }));
vi.mock("@/lib/db.server", () => ({ supabaseAdmin: { rpc: m.rpc, from: m.from } }));
vi.mock("@/lib/cloud-password.server", () => ({
  verifyCloudPassword: m.verify,
  hashCloudPassword: m.hash,
  freshCloudVerification: m.fresh,
}));
import { cloudPasswordLogin, cloudSaveAccount } from "@/lib/cloud-account.functions";
describe("Cloud account authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ACTES_CLOUD_SESSION_SECRET", "test-only");
  });
  it("never grants identity for incorrect password", async () => {
    const update = vi.fn(),
      clear = vi.fn();
    m.session.mockResolvedValue({ id: "test", data: {}, update, clear });
    m.rpc.mockResolvedValue({ data: true, error: null });
    m.from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { password_hash: "hash", session_version: 1 },
            error: null,
          }),
        }),
      }),
    });
    m.verify.mockResolvedValue(false);
    await expect(
      cloudPasswordLogin({ data: { phone: "777123456", password: "wrong" } }),
    ).rejects.toThrow("غير صحيحة");
    expect(update).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
  });
  it("establishes identity only after successful password verification", async () => {
    const update = vi.fn(),
      clear = vi.fn();
    m.session.mockResolvedValue({ id: "test", data: {}, update, clear });
    m.rpc.mockResolvedValue({ data: true, error: null });
    m.from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { password_hash: "hash", session_version: 3 },
            error: null,
          }),
        }),
      }),
    });
    m.verify.mockResolvedValue(true);
    await cloudPasswordLogin({ data: { phone: "777123456", password: "correct" } });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ phone: "967777123456", accountVersion: 3 }),
    );
  });
  it("rejects rate-limited attempts before looking up a user", async () => {
    m.session.mockResolvedValue({ id: "test", data: {} });
    m.rpc.mockResolvedValue({ data: false, error: null });
    await expect(
      cloudPasswordLogin({ data: { phone: "777123456", password: "correct" } }),
    ).rejects.toThrow("محاولات كثيرة");
    expect(m.from).not.toHaveBeenCalled();
  });
  it.each(["register", "reset"] as const)(
    "requires fresh SMS verification for %s",
    async (mode) => {
      m.session.mockResolvedValue({ data: { phone: "967777123456" } });
      m.fresh.mockReturnValue(false);
      await expect(
        cloudSaveAccount({
          data: {
            mode,
            password: "password-123",
            username: "owner",
            displayName: "Owner",
            accountType: "installer",
          },
        }),
      ).rejects.toThrow("تحقق");
      expect(m.rpc).not.toHaveBeenCalled();
    },
  );
  it("saves account type without assigning privileges", async () => {
    const update = vi.fn();
    m.session.mockResolvedValue({ data: { phone: "967777123456" }, update });
    m.fresh.mockReturnValue(true);
    m.hash.mockResolvedValue("salted-hash");
    m.rpc.mockResolvedValue({ data: 1, error: null });
    await cloudSaveAccount({
      data: {
        mode: "register",
        password: "password-123",
        username: "owner",
        displayName: "Owner",
        accountType: "installer",
      },
    });
    expect(m.rpc).toHaveBeenCalledWith(
      "save_cloud_account",
      expect.objectContaining({ p_type: "installer", p_hash: "salted-hash" }),
    );
    expect(m.rpc).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({ accountVersion: 1 });
  });
});
