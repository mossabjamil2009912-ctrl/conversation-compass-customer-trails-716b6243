import { describe, it, expect } from "vitest";
import { cloudPhone, isCloudPath, isCloudQuery } from "@/lib/actes-cloud";
import { verificationHash } from "@/lib/actes-cloud.server";
describe("ACTES Cloud access rules", () => {
  it.each(["773590979", "+967773590979", "967 773 590 979", "٧٧٣٥٩٠٩٧٩"])(
    "normalizes a supported phone without granting ownership: %s",
    (raw) => {
      expect(cloudPhone(raw)).toBe("+967773590979");
    },
  );
  it.each(["123", "+967123456789", "773590979000", "abc773590979"])(
    "rejects invalid phones: %s",
    (raw) => expect(cloudPhone(raw)).toBeNull(),
  );
  it("keeps Cloud paths isolated from the existing customer app", () => {
    expect(isCloudPath("/cloud")).toBe(true);
    expect(isCloudPath("/cloud/home")).toBe(true);
    expect(isCloudPath("/cloudish")).toBe(false);
    expect(isCloudPath("/customer")).toBe(false);
  });
  it("excludes private Cloud data including shared station query keys from persistence", () => {
    expect(isCloudQuery(["cloud:messages", "station-1"])).toBe(true);
    expect(isCloudQuery(["st-ch", "cloud:station-1", "day"])).toBe(true);
    expect(isCloudQuery(["catalog"])).toBe(false);
  });
  it("binds the verification code to its request", () => {
    const secret = "test-only-session-key";
    expect(verificationHash("request-a", "123456", secret)).not.toBe(
      verificationHash("request-b", "123456", secret),
    );
    expect(verificationHash("request-a", "123456", secret)).not.toBe(
      verificationHash("request-a", "654321", secret),
    );
  });
});
