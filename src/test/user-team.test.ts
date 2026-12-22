import { describe, expect, it } from "vitest";
import { matchMember, normPhone } from "@/lib/user-team";

const team = [
  { id: "a", name: "محمد أحمد", phone: "773903901", active: true },
  { id: "b", name: "علي", phone: "711111111", active: false },
];

describe("فريق المستخدم sign-in", () => {
  it("accepts the same phone written in different formats", () => {
    expect(normPhone("+967 773 903 901")).toBe("773903901");
    expect(normPhone("00967773903901")).toBe("773903901");
    expect(normPhone("0773903901")).toBe("773903901");
  });
  it("lets in a registered phone without a name", () => {
    expect(matchMember(team, "0773903901")?.id).toBe("a");
  });
  it("refuses a phone that is not on the list", () => {
    expect(matchMember(team, "700000000")).toBeNull();
  });
  it("accepts Arabic digits without a name", () => {
    expect(matchMember(team, "٧٧٣٩٠٣٩٠١")?.id).toBe("a");
  });
  it("refuses a paused member", () => {
    expect(matchMember(team, "711111111")).toBeNull();
  });
});

it("rejects an empty phone", () => { expect(matchMember(team, "")).toBeNull(); });
