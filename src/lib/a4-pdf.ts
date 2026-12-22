import { PDFDocument, degrees } from "pdf-lib";

export const A4_WIDTH = 595.28;
export const A4_HEIGHT = 841.89;

/** Fit the entire page to A4, never crop or distort supplier artwork. */
export async function normalizeA4Pdf(bytes: Uint8Array): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes);
  if (!source.getPageCount()) throw new Error("ملف PDF فارغ");
  const isA4 = source.getPages().every((p) => {
    const { width, height } = p.getSize();
    return Math.abs(Math.min(width, height) - A4_WIDTH) < 1 && Math.abs(Math.max(width, height) - A4_HEIGHT) < 1;
  });
  if (isA4) return bytes;
  const out = await PDFDocument.create();
  const title = source.getTitle();
  if (title) out.setTitle(title);
  for (const original of source.getPages()) {
    const size = original.getSize();
    if (Math.abs(Math.min(size.width, size.height) - A4_WIDTH) < 1 && Math.abs(Math.max(size.width, size.height) - A4_HEIGHT) < 1) {
      const [copy] = await out.copyPages(source, [source.getPages().indexOf(original)]);
      out.addPage(copy!);
      continue;
    }
    const crop = original.getCropBox();
    const rotation = ((original.getRotation().angle % 360) + 360) % 360;
    const sideways = rotation === 90 || rotation === 270;
    const width = sideways ? crop.height : crop.width;
    const height = sideways ? crop.width : crop.height;
    const landscape = width > height;
    const pw = landscape ? A4_HEIGHT : A4_WIDTH;
    const ph = landscape ? A4_WIDTH : A4_HEIGHT;
    const page = out.addPage([pw, ph]);
    const embedded = await out.embedPage(original, { left: crop.x, bottom: crop.y, right: crop.x + crop.width, top: crop.y + crop.height });
    // 5 mm printable margin for non-A4 documents; original A4 pages stay untouched.
    const margin = 5 * 72 / 25.4;
    const scale = Math.min((pw - 2 * margin) / width, (ph - 2 * margin) / height);
    const left = (pw - width * scale) / 2;
    const bottom = (ph - height * scale) / 2;
    page.drawPage(embedded, {
      x: left + (rotation === 180 || rotation === 270 ? width * scale : 0),
      y: bottom + (rotation === 90 || rotation === 180 ? height * scale : 0),
      xScale: scale,
      yScale: scale,
      rotate: degrees(-rotation),
    });
  }
  return out.save();
}

export async function a4PdfBlob(blob: Blob): Promise<Blob> {
  const input = new Uint8Array(await blob.arrayBuffer());
  const output = await normalizeA4Pdf(input);
  return output === input && blob.type === "application/pdf" ? blob : new Blob([output as BlobPart], { type: "application/pdf" });
}