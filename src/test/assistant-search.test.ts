import { describe, expect, it } from "vitest";
import { encodeSearchEvidence, safeSearchUri, searchEnabled, splitSearchAnswer, SEARCH_MARKER, prefersProductResearch, researchConversation } from "@/lib/assistant-search";

describe("public product research", () => {
  it("keeps private history out of the search-enabled conversation", () => {
    const question = { role: "user", content: "مواصفات Enphase IQ8M" };
    expect(researchConversation([{ role: "user", content: "عنواني الخاص ورقم هاتفي" }, { role: "assistant", content: "بيانات محطتك الخاصة" }, question])).toEqual([question]);
    const reference = { role: "user", content: "المنتج المقصود في المتابعة: Enphase IQ8M" };
    expect(researchConversation([reference, question])).toEqual([reference, question]);
  });
  it("does not mistake a missing-catalog specification question for a file request", () => {
    expect(prefersProductResearch("ما مواصفات انفرتر Enphase IQ8M؟ إن لم تجده في الكتالوج ابحث في موقع الشركة المصنعة الأصلي")).toBe(true);
    expect(prefersProductResearch("ارسل كتالوج مواصفات انفرتر Solis")).toBe(false);
  });
  it.each(["مواصفات انفرتر Deye SUN-12K-SG04LP3-EU", "هل تتوافق بطارية Pylontech مع Solis؟", "كم MPPT لانفرتر هواوي؟"])("allows product research: %s", (question) => {
    expect(searchEnabled(question)).toBe(true);
  });
  it.each(["كم سعر سوليس 50؟", "فاتورتي ثلاثين ألف في خمسة عشر يوم", "ما حالة محطتي الآن؟", "رقم العميل 967700000000", "مواصفات سوليس ورقمي ٩٦٧٧٠٠٠٠٠٠٠٠", "ليش سألت عن الفاتورة؟"])("does not search private/company-price requests: %s", (question) => {
    expect(searchEnabled(question)).toBe(false);
  });
  it("keeps normal and partially streamed answers readable", () => {
    expect(splitSearchAnswer("answer")).toEqual({ text: "answer" });
    expect(splitSearchAnswer(`answer${SEARCH_MARKER}%7B`)).toEqual({ text: "answer" });
  });
  it("rejects unsafe source links", () => {
    for (const uri of ["javascript:alert(1)", "http://example.com", "https://user:password@example.com", "invalid"]) expect(safeSearchUri(uri)).toBeNull();
    const wire = encodeSearchEvidence({ sources: [{ uri: "javascript:alert(1)", title: "unsafe" }], suggestions: "" });
    expect(splitSearchAnswer(wire).evidence?.sources).toEqual([]);
  });
});