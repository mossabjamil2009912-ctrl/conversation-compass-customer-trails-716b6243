import { describe, expect, it } from "vitest";
import { approvedBackupRepository } from "@/lib/backup-destination";
describe("Explicit private backup destination", () => {
  it("never supplies an imported default", () => {
    expect(approvedBackupRepository(undefined)).toBeNull();
    expect(approvedBackupRepository(" ")).toBeNull();
  });
  it("accepts only a repository name, not an arbitrary URL or traversal", () => {
    expect(approvedBackupRepository(" owner/actes-backup ")).toBe("owner/actes-backup");
    for (const value of ["https://example.org/repo", "owner/repo/path", "owner/..", "owner/.", "owner/repo?token=test", "../repo"]) expect(approvedBackupRepository(value)).toBeNull();
  });
});
