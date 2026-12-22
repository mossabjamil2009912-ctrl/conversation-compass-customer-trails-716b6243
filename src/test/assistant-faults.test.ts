import { describe, expect, it } from "vitest";
import { faultRequest, faultClarification, faultSearchQuery, isFaultQuestion } from "@/lib/assistant-faults";
import { manufacturerUrl, validateFaultAnalysis, containsIdentifier } from "@/lib/assistant-fault-evidence";

describe("fault guidance", () => {
  it("does not route billing/login or microphone errors to inverter diagnosis", () => {
    for (const text of ["خطأ في الفاتورة", "كود الدخول", "عطل الميكروفون", "تعذر الطباعة"]) expect(isFaultQuestion(text)).toBe(false);
  });
  it("preserves prefixes and zeros in spoken/written Arabic codes", () => {
    const r = faultRequest("انفرتر Deye SUN-6K-SG04LP1-EU كود F٠١٨", []);
    expect(r.code).toBe("F018"); expect(r.model).toBe("SUN-6K-SG04LP1-EU"); expect(faultClarification(r)).toBeNull();
  });
  it("asks the model before interpreting Solis code 23", () => { expect(faultClarification(faultRequest("كود 23 في سوليس", []))).toContain("ما موديل"); });
  it("maintains context for follow-ups, but does not inherit another manufacturer's model/code", () => {
    const earlier = ["Deye SUN-6K-SG04LP1-EU كود F18"];
    expect(faultRequest("ظهر نفس الكود", earlier)).toMatchObject({ model: "SUN-6K-SG04LP1-EU", code: "F18" });
    expect(faultRequest("انفرتر سوليس كود 23", earlier)).toMatchObject({ brand: "Solis", model: "", code: "23" });
  });
  it("does not send private user text into fault search", () => {
    const r = faultRequest("Deye SUN-6K-SG04LP1-EU F18 رقمي 967700000000 وعنواني سري", []);
    expect(faultSearchQuery(r)).toBe("Deye SUN-6K-SG04LP1-EU F18 inverter fault code official user manual");
  });
  it("offers immediate safe guidance for smoke without waiting for a source", () => { const r = faultRequest("دخان من الانفرتر كود F18", []); expect(isFaultQuestion("دخان من الانفرتر")).toBe(true); expect(faultClarification(r)).toContain("ابتعد عن الجهاز"); });
  it("allows official domains only and rejects lookalikes, private IPs and credentials", () => {
    expect(manufacturerUrl("https://www.deyeinverter.com/manual.pdf", "Deye")).not.toBeNull();
    for (const url of ["https://deyeinverter.com.evil.example/a", "https://127.0.0.1/a", "https://user:pass@www.deyeinverter.com/a", "http://www.deyeinverter.com/a", "https://www.deyeinverter.com:8443/a"]) expect(manufacturerUrl(url, "Deye")).toBeNull();
  });
  // Deliberately synthetic code meaning; not a real manufacturer's diagnosis.
  const request = faultRequest("Deye SUN-6K-SG04LP1-EU F018", []);
  const sources = [{ title: "test manual", uri: "https://www.deyeinverter.com/test", page: 12, text: "SUN-6K-SG04LP1-EU. F018 TEST CODE ONLY. TEST CAUSE ONLY." }];
  const result = { model: request.model, code: request.code, conflict: false, source: 0, meaning: "اختبار فقط", quote: "F018 TEST CODE ONLY", causes: [{ text: "سبب اختبار", quote: "TEST CAUSE ONLY" }] };
  it("requires literal code evidence for the exact model and retains documented causes", () => { expect(validateFaultAnalysis(result, request, sources)?.causes).toHaveLength(1); });
  it("rejects a different model/code, conflicting sources and invented quotes", () => {
    for (const patch of [{ model: "SUN-OTHER" }, { code: "F18" }, { conflict: true }, { quote: "F018 imagined source" }, { source: 9 }]) expect(validateFaultAnalysis({ ...result, ...patch }, request, sources)).toBeNull();
  });
  it("does not match code prefixes or a different literal model number", () => {
    expect(containsIdentifier("F0180", "F018")).toBe(false);
    expect(containsIdentifier("SUN-3x6K", "SUN-3.6K")).toBe(false);
    expect(containsIdentifier("SUN-3.6K", "SUN-3.6K")).toBe(true);
    expect(containsIdentifier("SUN-6K-OTHER", "SUN-6K")).toBe(false);
  });
  it("asks the code again when the user changes the model", () => {
    expect(faultRequest("موديل SUN-12K-SG04LP1-EU", ["Deye SUN-6K-SG04LP1-EU F018"]).code).toBe("");
  });
  it("does not present an invented cause as documented", () => { expect(validateFaultAnalysis({ ...result, causes: [{ text: "invented", quote: "not in the manual" }] }, request, sources)?.causes).toEqual([]); });
});
