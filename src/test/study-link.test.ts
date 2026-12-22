import { describe, expect, it } from "vitest";
import { buildStudyLink } from "@/lib/study-link.server";

describe("system-file redirector", () => {
  it("uses the destination application with the same file code", () => {
    expect(buildStudyLink("abcdefgh", "https://new-actes.example.com")).toBe("https://new-actes.example.com/s/abcdefgh");
  });
  it.each(["", "abcdefg", "abcdefghi", "../files", "ABCDefgh", "ab?defgh"])(
    "rejects invalid code %s",
    (code) => {
      expect(() => buildStudyLink(code, "https://new-actes.example.com")).toThrow();
    },
  );
});
