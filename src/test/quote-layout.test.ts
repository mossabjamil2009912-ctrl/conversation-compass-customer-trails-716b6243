import { afterEach, expect, it, vi } from "vitest";
import { paginateQuoteSheets } from "@/lib/quote-layout";
import { quoteBody } from "@/lib/quote-document";
import type { Line } from "@/lib/quote-calculations";
afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); });
const lines: Line[] = [
  { key: "PV_TEST", name: "ألواح", unit: "حبة", qty: 10, price: 100, specs: ["القدرة: 595 واط"] },
  { key: "INV_TEST", name: "إنفرتر", unit: "حبة", qty: 1, price: 500, specs: ["القدرة: 8 كيلوواط"] },
  { key: "BAT_TEST", name: "بطارية", unit: "حبة", qty: 2, price: 1800, specs: ["السعة: 16 كيلوواط ساعة"] },
];
function mount(ls = lines) {
  const { html } = quoteBody("Q-TEST", { name: "عميل", phone: "", city: "صنعاء" }, ls, "", "http://localhost:8080");
  document.body.innerHTML = html;
  const root = document.querySelector<HTMLElement>(".qt")!;
  paginateQuoteSheets(root);
  return root;
}
it("preserves the single cable estimate note after the total and before the footer for both quote audiences", () => {
  for (const hideItemPrices of [false, true]) {
    const { html } = quoteBody("Q-TEST", { name: "عميل", phone: "", city: "صنعاء" }, [
      ...lines,
      { key: "CABLE_TEST", name: "كابل DC", unit: "متر", qty: 30, price: 1, specs: [] },
    ], "", undefined, hideItemPrices);
    document.body.innerHTML = html;
    const root = document.querySelector<HTMLElement>(".qt")!;
    paginateQuoteSheets(root);
    const note = root.querySelector(".notes")!;
    expect(root.querySelectorAll(".notes")).toHaveLength(1);
    expect(note.textContent).toBe("ملاحظة: أطوال الكابلات تقديرية، ويُحدد الطول الفعلي حسب مسافة الموقع.");
    expect(note.previousElementSibling?.querySelector("tr.tot")).not.toBeNull();
    expect(note.nextElementSibling?.className).toBe("ft");
    expect(root.textContent).not.toContain("غير شاملة أعمال التركيب");
  }
});
it("keeps only panels and batteries on page one and moves the inverter and total to later pages", () => {
  const root = mount();
  const sheets = root.querySelectorAll(".quote-sheet");
  expect(sheets).toHaveLength(2);
  expect([...sheets[0]!.querySelectorAll("tr.it")].map((r) => r.getAttribute("data-category"))).toEqual(["panels", "batteries"]);
  expect(sheets[0]!.querySelector("tr.tot")).toBeNull();
  expect(sheets[1]!.querySelector("tr.it")?.getAttribute("data-category")).toBe("inverters");
  expect(sheets[1]!.querySelector("tr.tot")?.textContent).toContain("5,100.00");
  expect(root.querySelectorAll(".sl")).toHaveLength(3);
  paginateQuoteSheets(root);
  expect(root.querySelectorAll(".quote-sheet")).toHaveLength(2);
});
it("repeats the complete column header on every quote sheet including the last", () => {
  const root = mount();
  const sheets = [...root.querySelectorAll(".quote-sheet")];
  expect(sheets).toHaveLength(2);
  for (const sheet of sheets) {
    expect(sheet.querySelectorAll(".items thead")).toHaveLength(1);
    expect([...sheet.querySelectorAll(".items thead th")].map((cell) => cell.textContent)).toEqual([
      "م", "الصنف والمواصفات", "الوحدة", "الكمية", "السعر", "الإجمالي",
    ]);
  }
});
it("keeps the brand header and customer details only on the first sheet", () => {
  const root = mount();
  const sheets = [...root.querySelectorAll(".quote-sheet")];
  expect(sheets).toHaveLength(2);
  expect(sheets[0]!.querySelectorAll(".hdr")).toHaveLength(1);
  expect(sheets[0]!.querySelectorAll(".info")).toHaveLength(1);
  expect(sheets[1]!.querySelector(".hdr")).toBeNull();
  expect(sheets[1]!.querySelector(".info")).toBeNull();
  expect(sheets[1]!.firstElementChild?.className).toBe("items");
});
it("preserves the loaded header element rather than cloning an undecoded image", () => {
  const { html } = quoteBody("Q-TEST", { name: "عميل", phone: "", city: "صنعاء" }, lines, "", "http://localhost:8080");
  document.body.innerHTML = html;
  const root = document.querySelector<HTMLElement>(".qt")!;
  const header = root.querySelector(".hdr");
  paginateQuoteSheets(root);
  expect(root.querySelector(".quote-sheet .hdr")).toBe(header);
  expect(header?.getAttribute("width")).toBe("1800");
  expect(header?.getAttribute("height")).toBe("342");
});
it("embeds header and QR artwork without using the server origin", () => {
  const { html } = quoteBody("Q-TEST", { name: "عميل", phone: "", city: "صنعاء" }, lines, "", "http://localhost:8080");
  document.body.innerHTML = html;
  const images = [...document.querySelectorAll("img")];
  expect(images).toHaveLength(2);
  for (const image of images) {
    const src = image.getAttribute("src")!;
    expect(src).toMatch(/^data:image\/jpeg;base64,/);
    expect(atob(src.split(",")[1]!)).toMatch(/^\xff\xd8/);
  }
  expect(html).not.toContain("http://localhost:8080");
});
it("does not invent panels or batteries for quotes that contain neither", () => {
  const root = mount([lines[1]!]);
  expect(root.querySelectorAll(".quote-sheet")).toHaveLength(1);
  expect(root.querySelector("tr.it")?.textContent).toContain("إنفرتر");
  expect(root.querySelector("tr.tot")?.textContent).toContain("500.00");
});
it("tightens first-page spacing before splitting panels and batteries, without losing specifications", () => {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1000);
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
    if (!this.classList.contains("quote-sheet")) return 0;
    const count = this.querySelectorAll("tr.it").length;
    const compact = this.closest<HTMLElement>(".qt")?.style.getPropertyValue("--quote-leading") === "1.35";
    return count >= 2 ? (compact ? 990 : 1100) : 600;
  });
  const root = mount();
  const sheets = root.querySelectorAll(".quote-sheet");
  expect(sheets).toHaveLength(2);
  expect([...sheets[0]!.querySelectorAll("tr.it")].map((r) => r.getAttribute("data-category"))).toEqual(["panels", "batteries"]);
  expect(root.querySelectorAll(".sl")).toHaveLength(3);
  expect(root.style.getPropertyValue("--quote-leading")).toBe("1.35");
});