import { afterEach, describe, expect, it, vi } from "vitest";
import { Blob as NodeBlob } from "node:buffer";
import { PDFDocument, degrees } from "pdf-lib";
import { A4_WIDTH, A4_HEIGHT, a4PdfBlob, normalizeA4Pdf } from "@/lib/a4-pdf";
afterEach(() => vi.unstubAllGlobals());

async function make(sizes: [number, number][], rotation = 0) {
  const doc = await PDFDocument.create();
  doc.setTitle("ACTES test document");
  for (const size of sizes) {
    const page = doc.addPage(size);
    page.drawText("Complete page content", { x: 10, y: 10 });
    page.setRotation(degrees(rotation));
  }
  return doc.save();
}

describe("A4 document standard", () => {
  it("keeps existing A4 files unchanged", async () => {
    const bytes = await make([[A4_WIDTH, A4_HEIGHT], [A4_HEIGHT, A4_WIDTH]]);
    expect(await normalizeA4Pdf(bytes)).toBe(bytes);
  });
  it("fits all supplier pages to portrait or landscape A4 without losing pages", async () => {
    const bytes = await make([[612, 792], [1300, 460], [420, 420]]);
    const result = await PDFDocument.load(await normalizeA4Pdf(bytes));
    expect(result.getPageCount()).toBe(3);
    expect(result.getTitle()).toBe("ACTES test document");
    expect(result.getPages().map((p) => p.getSize())).toEqual([
      { width: A4_WIDTH, height: A4_HEIGHT },
      { width: A4_HEIGHT, height: A4_WIDTH },
      { width: A4_WIDTH, height: A4_HEIGHT },
    ]);
  });
  it.each([90, 270])("preserves the displayed orientation of a rotated %i-degree supplier page", async (rotation) => {
    const result = await PDFDocument.load(await normalizeA4Pdf(await make([[612, 792]], rotation)));
    expect(result.getPage(0).getSize()).toEqual({ width: A4_HEIGHT, height: A4_WIDTH });
    expect(result.getPage(0).getRotation().angle).toBe(0);
  });
  it("provides A4 PDF bytes to all file actions", async () => {
    vi.stubGlobal("Blob", NodeBlob);
    const blob = await a4PdfBlob(new Blob([await make([[612, 792]]) as BlobPart], { type: "application/pdf" }));
    expect(blob.type).toBe("application/pdf");
    const doc = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()));
    expect(doc.getPage(0).getSize()).toEqual({ width: A4_WIDTH, height: A4_HEIGHT });
  });
});