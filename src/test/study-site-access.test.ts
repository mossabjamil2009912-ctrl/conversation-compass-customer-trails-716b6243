import { beforeEach, describe, expect, it, vi } from "vitest";
const access = vi.hoisted(() => ({ require: vi.fn(), weather: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({
  inputValidator: (validate: (d: unknown) => unknown) => ({ handler: (handler: (arg: { data: unknown }) => unknown) => (arg: { data: unknown }) => handler({ data: validate(arg.data) }) }),
}) }));
vi.mock("@/lib/quote-access.server", () => ({ requireQuoteAccess: access.require }));
vi.mock("@/lib/pvgis.server", () => ({ fetchSite: access.weather }));
import { getStudySite } from "@/lib/user-reports.functions";
describe("system editor study access", () => {
  beforeEach(() => { access.require.mockReset(); access.weather.mockReset(); });
  it("verifies quote access before retrieving weather", async () => {
    access.require.mockRejectedValue(new Error("غير مصرح بالدخول"));
    await expect(getStudySite({ data: { city: "sanaa", tilt: 15, dir: "s" } })).rejects.toThrow("غير مصرح");
    expect(access.weather).not.toHaveBeenCalled();
  });
  it("accepts the existing staff credential for regenerated studies", async () => {
    access.require.mockResolvedValue({ mode: "admin" });
    access.weather.mockResolvedValue({ verified: true });
    const result = await getStudySite({ data: { pw: "test-only", city: "sanaa", tilt: 15, dir: "s" } });
    expect(access.require.mock.calls[0]?.[0]).toBe("test-only");
    expect(result).toEqual({ verified: true });
  });
});