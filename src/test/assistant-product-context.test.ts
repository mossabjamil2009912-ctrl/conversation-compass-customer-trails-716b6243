import { describe, expect, it } from "vitest";
import { contextualCatalogText, nextProductReference, parseCatalogRequest, pickCatalog, productRequest } from "@/lib/catalog-pick";
import { assistantStepOptions } from "@/lib/assistant-quote-flow";

const cats = [
  { id: "industrial", title: "Pylontech M5A-64", keywords: "PowerCube M5 64kWh" },
  { id: "uf", title: "Pylontech UF5000", keywords: "5.12kWh 51.2V" },
  { id: "fidus", title: "Pylontech Fidus FB-L-5.12", keywords: "5.12kWh 51.2V" },
];
describe("assistant product corrections", () => {
  it("never interprets M5 as five-kilo capacity", () => {
    expect(productRequest("كتالوج بايلونتك M5A-64").kw).not.toBe(5);
    expect(pickCatalog([cats[0]!], "pylontech", 5).kind).toBe("none");
  });
  it("asks between UF5000 and Fidus instead of silently picking a family", () => {
    const result = pickCatalog(cats, "pylontech", 5);
    expect(result).toEqual({ kind: "ask", options: ["UF5000", "Fidus"] });
  });
  it.each(["أقصد 5 كيلو", "5 كيلو أقصد", "٥كيلو اقصد"])("replaces the previous capacity for %s", (text) => {
    const reference = nextProductReference(text, "كتالوج بايلونتك M5A-64");
    expect(parseCatalogRequest(reference)).toEqual({ brand: "pylontech", kw: 5 });
    expect(reference).not.toContain("M5A");
    expect(pickCatalog(cats, "pylontech", 5, "datasheet", reference).kind).toBe("ask");
  });
  it("keeps the UF model for catalogha even when Fidus is newer", () => {
    const text = contextualCatalogText("كتالوجها", "Pylontech UF5000");
    const req = parseCatalogRequest(text)!;
    const result = pickCatalog(cats, req.brand, req.kw, "datasheet", text);
    expect(result.kind === "one" && result.cat.id).toBe("uf");
  });
  it("accepts a model-only answer to a catalog clarification", () => {
    const text = contextualCatalogText("UF5000", "كتالوج بايلونتك 5 كيلو");
    const req = parseCatalogRequest(text)!;
    const result = pickCatalog(cats, req.brand, req.kw, "datasheet", text);
    expect(result.kind === "one" && result.cat.id).toBe("uf");
  });
  it("chooses the named UF5000 even when the library contains multiple language records", () => {
    const result = pickCatalog([...cats, { ...cats[1]!, id: "uf-ar", title: "بايلونتك UF5000" }], "pylontech", null, "datasheet", "كتالوج UF5000");
    expect(result.kind === "one" && ["uf", "uf-ar"].includes(result.cat.id)).toBe(true);
  });
  it.each(["هل تتوافق بطارية فيدوس برو مع ليو باور 6.2", "كيف أربط بطارية فيدوس بالانفرتر؟", "طريقة تركيب بطارية فيدوس"])("leaves the technical question %s to the answer path", (text) => {
    expect(parseCatalogRequest(text)).toBeNull();
  });
  it("still recognizes an explicit request for a compatibility list", () => {
    expect(parseCatalogRequest("ارسل قائمة توافق بايلونتك")).toEqual({ brand: "pylontech", kw: null });
  });
  it("does not reset a quote from assistant navigation", () => {
    const options = [{ id: "reset" }, { id: "quote" }, { id: "blocked", disabled: true }];
    expect(assistantStepOptions(options, false).map((o) => o.id)).toEqual(["quote"]);
    expect(assistantStepOptions(options, true)).toEqual([]);
  });
});