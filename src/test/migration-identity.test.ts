import { describe, expect, it } from "vitest";
import { verifiedIdentityEmail } from "../lib/migration-identity";
describe("migration identity verification", () => {
  it("refuses unverified email ownership", () => {
    expect(verifiedIdentityEmail({ id: "user-a", email: "owner@example.com" })).toBeNull();
  });
  it("normalizes a verified account email for unique original-identity matching", () => {
    expect(verifiedIdentityEmail({ id: "user-a", email: " Owner@Example.com ", email_confirmed_at: "2026-12-21T00:00:00Z" })).toBe("owner@example.com");
  });
});