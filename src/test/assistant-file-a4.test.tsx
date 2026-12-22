import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AssistantFileCard } from "@/components/catalogs/AssistantFileCard";
const fake = vi.hoisted(() => ({ normalize: vi.fn(), download: vi.fn(), share: vi.fn() }));
vi.mock("@/lib/a4-pdf", () => ({ a4PdfBlob: fake.normalize }));
vi.mock("@/lib/file-share", () => ({ downloadBlob: fake.download, shareBlob: fake.share }));
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); });
it("downloads the normalized A4 PDF from the assistant card instead of the source URL", async () => {
  const original = new Blob(["source"], { type: "application/pdf" });
  const a4 = new Blob(["A4 version"], { type: "application/pdf" });
  fake.normalize.mockResolvedValue(a4);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, blob: async () => original }));
  render(<AssistantFileCard file={{ title: "كتالوج", url: "/catalog.pdf", media_type: "pdf" }} onOpen={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "تحميل" }));
  await vi.waitFor(() => expect(fake.download).toHaveBeenCalledWith(a4, "كتالوج.pdf"));
  expect(fake.normalize).toHaveBeenCalledWith(original);
});
it("shares the same A4 file from the assistant card", async () => {
  const original = new Blob(["source"], { type: "application/pdf" });
  const a4 = new Blob(["A4 version"], { type: "application/pdf" });
  fake.normalize.mockResolvedValue(a4);
  render(<AssistantFileCard file={{ title: "عرض السعر", url: "/quote.pdf", media_type: "pdf", blob: original }} onOpen={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "مشاركة الملف" }));
  await vi.waitFor(() => expect(fake.share).toHaveBeenCalledWith(a4, "عرض السعر.pdf"));
});