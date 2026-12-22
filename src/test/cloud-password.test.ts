import { describe, expect, it, vi, beforeEach } from "vitest";
import { webcrypto } from "node:crypto";
import {
  freshCloudVerification,
  hashCloudPassword,
  verifyCloudPassword,
} from "@/lib/cloud-password.server";
describe("Cloud phone account credentials", () => {
  beforeEach(() => vi.stubGlobal("crypto", webcrypto));
  it("verifies the correct password and rejects a wrong password", async () => {
    const hash = await hashCloudPassword("owner-password-1");
    expect(hash).not.toContain("owner-password-1");
    expect(await verifyCloudPassword("owner-password-1", hash)).toBe(true);
    expect(await verifyCloudPassword("wrong-password", hash)).toBe(false);
  });
  it("uses a unique salt for each account password", async () => {
    expect(await hashCloudPassword("same-password")).not.toBe(
      await hashCloudPassword("same-password"),
    );
  });
  it("requires a recently verified phone for registration and recovery", () => {
    const now = Date.parse("2026-12-22T15:00:00Z");
    expect(
      freshCloudVerification({ phone: "967777123456", verifiedAt: "2026-12-22T14:59:00Z" }, now),
    ).toBe(true);
    expect(
      freshCloudVerification({ phone: "967777123456", verifiedAt: "2026-12-22T14:54:00Z" }, now),
    ).toBe(false);
    expect(freshCloudVerification({ phone: "967777123456" }, now)).toBe(false);
  });
  it("never accepts an invitation or password login as SMS verification", () => {
    const now = Date.parse("2026-12-22T15:00:00Z");
    const data = { phone: "967777123456", verifiedAt: "2026-12-22T14:59:00Z" };
    expect(freshCloudVerification({ ...data, portalToken: "invitation" }, now)).toBe(false);
    expect(freshCloudVerification({ ...data, accountVersion: 1 }, now)).toBe(false);
  });
});
