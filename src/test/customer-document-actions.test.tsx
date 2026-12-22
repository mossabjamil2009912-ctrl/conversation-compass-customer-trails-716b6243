import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const fake = vi.hoisted(() => ({ prepare: vi.fn(), download: vi.fn(), finish: vi.fn(), fetch: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/customer-documents.functions", () => ({ prepareCustomerDocument: fake.prepare, downloadCustomerDocument: fake.download, finishCustomerDocument: fake.finish }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/use-back-layer", () => ({ useBackLayer: vi.fn() }));
vi.mock("@/components/PdfView", () => ({ PdfView: () => <div>معاينة PDF</div> }));
import { CustomerDocumentActions } from "@/components/CustomerDocumentActions";
import { DOCUMENT_LABELS } from "@/lib/customer-documents";
import { assistantRequestNotice } from "@/lib/assistant-presentation";
beforeEach(() => {
  vi.clearAllMocks();
  fake.prepare.mockResolvedValue({ ready: true, code: "DOC-0123456789ABCDEF0123", quoteNo: "ACTES-Q-123" });
  fake.download.mockResolvedValue({ url: "https://example.test/quote.pdf" });
  fake.fetch.mockResolvedValue(new Response("pdf"));
  vi.stubGlobal("fetch", fake.fetch);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function mount() {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
    <CustomerDocumentActions pw="" hasSpec name="عميل اختبار" daily={100} loads={null} ensureQuote={async () => "quote-id"} />
  </QueryClientProvider>);
}
it.each(["sld", "pvsyst", "feas"] as const)("requests %s through the same WhatsApp notice without opening a PDF", async (kind) => {
  mount(); fireEvent.click(screen.getByRole("button", { name: DOCUMENT_LABELS[kind] }));
  const link = await screen.findByRole("link", { name: "إشعار وتأكيد الطلب عبر واتساب" });
  expect(screen.getByText(assistantRequestNotice(kind))).toBeVisible();
  expect(new URL(link.getAttribute("href")!).searchParams.get("text")).toContain("ACTES-Q-123. رمز الطلب: DOC-0123456789ABCDEF0123");
  expect(fake.prepare).toHaveBeenCalledOnce();
  expect(fake.download).not.toHaveBeenCalled();
  expect(fake.fetch).not.toHaveBeenCalled();
  expect(screen.queryByText("معاينة PDF")).toBeNull();
});
it.each(["quote", "catalogs"] as const)("keeps %s directly viewable after requesting it", async (kind) => {
  mount(); fireEvent.click(screen.getByRole("button", { name: DOCUMENT_LABELS[kind] }));
  expect(await screen.findByText("معاينة PDF")).toBeVisible();
  expect(fake.download).toHaveBeenCalledOnce();
  expect(screen.queryByRole("link", { name: "إشعار وتأكيد الطلب عبر واتساب" })).toBeNull();
});