import { afterEach, expect, it, vi } from "vitest";
import { catalogPdfUrl, CATALOG_ORIGIN } from "@/lib/catalog-source";
import { serveCatalogPdf } from "@/lib/catalog-pdf.server";
const source = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/lib/catalog-remote.server", () => ({ remoteList: source.list }));
const id = "39fd8c02-79c4-4b72-bfb2-6ab54c2423fd";
const url = `${CATALOG_ORIGIN}/catalogs/${id}.pdf`;
const request = () => new Request(`https://app.test/api/public/catalog-pdf?id=${id}`);
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
it("delivers the listed HiTHIUM PDF from the app without an external browser fetch", async () => {
  source.list.mockResolvedValue({ catalogs: [{ id, file_url: url, media_type: "pdf" }] });
  const fetcher = vi.fn().mockResolvedValue(new Response("%PDF-1.7", { headers: { "content-type": "application/pdf" } }));
  vi.stubGlobal("fetch", fetcher);
  const response = await serveCatalogPdf(request());
  expect(catalogPdfUrl(url)).toBe(`/api/public/catalog-pdf?id=${id}`);
  expect(response.status).toBe(200);
  expect(await response.text()).toBe("%PDF-1.7");
  expect(fetcher).toHaveBeenCalledWith(url, expect.objectContaining({ redirect: "manual" }));
});
it("leaves the working asset URL and other providers unchanged", () => {
  const asset = `${CATALOG_ORIGIN}/media/imported/uuid/file.pdf`;
  expect(catalogPdfUrl(asset)).toBe(asset);
  expect(catalogPdfUrl(`https://other.test/catalogs/${id}.pdf`)).toContain("other.test");
});
it("refuses unknown catalog IDs and arbitrary URL injection without fetching", async () => {
  source.list.mockResolvedValue({ catalogs: [] });
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  expect((await serveCatalogPdf(request())).status).toBe(404);
  expect((await serveCatalogPdf(new Request("https://app.test/api/public/catalog-pdf?id=https://private.test"))).status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
});
it("does not follow a source redirect or serve HTML as a PDF", async () => {
  source.list.mockResolvedValue({ catalogs: [{ id, file_url: url, media_type: "pdf" }] });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("blocked", { status: 302, headers: { location: "https://private.test" } })));
  expect((await serveCatalogPdf(request())).status).toBe(502);
});