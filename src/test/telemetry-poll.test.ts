import { afterEach, describe, expect, it, vi } from "vitest";
const rpc = vi.hoisted(() => vi.fn());
const from = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db.server", () => ({ supabaseAdmin: { rpc, from } }));
vi.mock("@/lib/telemetry/station-sync.server", () => ({ syncAccountStations: vi.fn(async () => {}) }));
afterEach(() => vi.clearAllMocks());
describe("fleet polling reservation", () => {
  it("skips duplicate polls before reading stations or contacting any provider", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const { pollAll } = await import("@/lib/telemetry/poll.server");
    await expect(pollAll()).resolves.toEqual({ systems: 0, ok: 0, failed: 0, skipped: true });
    expect(rpc).toHaveBeenCalledWith("claim_telemetry_poll", {
      p_manual: false, p_lock_until: expect.any(String),
    });
    expect(from).not.toHaveBeenCalled();
  });
  it("fails closed when the shared reservation cannot be checked", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "unavailable" } });
    const { pollAll } = await import("@/lib/telemetry/poll.server");
    await expect(pollAll()).rejects.toThrow("حجز");
    expect(from).not.toHaveBeenCalled();
  });
  it("requests a bounded manual refresh without bypassing the shared reservation", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const { pollAll } = await import("@/lib/telemetry/poll.server");
    await expect(pollAll(true)).resolves.toMatchObject({ skipped: true });
    expect(rpc).toHaveBeenCalledWith("claim_telemetry_poll", {
      p_manual: true, p_lock_until: expect.any(String),
    });
    expect(from).not.toHaveBeenCalled();
  });
  it("releases the same in-flight reservation when station loading fails", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    from.mockImplementation(() => { throw new Error("station loading failed"); });
    const { pollAll } = await import("@/lib/telemetry/poll.server");
    await expect(pollAll()).rejects.toThrow("station loading failed");
    const claim = rpc.mock.calls.find((call) => call[0] === "claim_telemetry_poll");
    expect(rpc).toHaveBeenCalledWith("release_telemetry_poll", {
      p_lock_until: claim?.[1]?.p_lock_until,
    });
  });
});