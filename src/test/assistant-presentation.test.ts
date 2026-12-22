import { describe, expect, it } from "vitest";
import { assistantAnswerStyle, assistantDelivery, assistantRequestLink } from "@/lib/assistant-presentation";
import { DOCUMENT_KINDS, documentWaitSeconds } from "@/lib/customer-documents";

describe("assistant response and delivery rules", () => {
  it("keeps everyday follow-ups conversational and explains why questions", () => {
    expect(assistantAnswerStyle("لما")).toBe("conversational");
    expect(assistantAnswerStyle("أريد نصيحتك للمنزل")).toBe("conversational");
    expect(assistantAnswerStyle("ليش تسأل كم استهلك؟")).toBe("detailed");
  });
  for (const question of ["مواصفات سوليس", "مواصفات سوليس ٥٠", "مميزات بطارية فيدوس", "اشرح مواصفات سوليس 50"]) {
    it(`details ${question}`, () => expect(assistantAnswerStyle(question)).toBe("detailed"));
  }
  for (const question of ["كم MPPT لسوليس ٥٠", "سعر سوليس 50", "مواصفات سوليس كم mppt", "بكم البطارية"]) {
    it(`focuses ${question}`, () => expect(assistantAnswerStyle(question)).toBe("focused"));
  }
  for (const kind of DOCUMENT_KINDS) {
    it(`opens ${kind} outside customer mode`, () => expect(assistantDelivery(false, kind)).toBe("inline"));
    it(`routes customer ${kind} correctly`, () => {
      expect(assistantDelivery(true, kind)).toBe(kind === "quote" || kind === "catalogs" ? "inline" : "whatsapp");
      expect(documentWaitSeconds(kind)).toBe(kind === "quote" || kind === "catalogs" ? 0 : 300);
    });
  }
  it("keeps the bot capability and quote reference in the ready annual study message", () => {
    const url = new URL(assistantRequestLink("pvsyst", "ACTES-Q-123", "DOC-0123456789ABCDEF0123"));
    expect(url.pathname).toBe("/967785588400");
    expect(url.searchParams.get("text")).toBe("أريد دراسة الأداء السنوي لمنظومة عرض السعر ACTES-Q-123. رمز الطلب: DOC-0123456789ABCDEF0123");
    expect(url.searchParams.get("text")?.match(/DOC-[A-F0-9]{20}/)?.[0]).toBe("DOC-0123456789ABCDEF0123");
  });
});
