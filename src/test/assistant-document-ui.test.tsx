import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CatalogAssistant } from "@/components/catalogs/CatalogAssistant";
const fake = vi.hoisted(() => ({ prepare: vi.fn(), download: vi.fn(), talk: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/assistant-quote.functions", () => ({ talkQuote: fake.talk }));
vi.mock("@/lib/assistant-documents.functions", () => ({ prepareAssistantDocument: fake.prepare, downloadAssistantDocument: fake.download, finishAssistantDocument: vi.fn() }));
vi.mock("@/lib/catalogs.functions", () => ({ findCatalogFile: async () => null }));
vi.mock("@/components/PdfView", () => ({ PdfView: () => <div>معاينة PDF</div> }));
vi.mock("@/lib/use-back-layer", () => ({ useBackLayer: vi.fn() }));
beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  fake.talk.mockResolvedValue({ token: "token-test", quoteNo: "ACTES-Q-123", handled: true, result: { step: { id: "result", terminal: true, options: [{ id: "reset", label: "الرجوع للبداية" }], fields: [] }, state: { answers: [] } }, draft: {} });
  fake.prepare.mockResolvedValue({ ready: true, code: "DOC-0123456789ABCDEF0123", quoteNo: "ACTES-Q-123" });
  fake.download.mockResolvedValue({ url: "https://example.test/file.pdf" });
});
afterEach(cleanup);
function mount(customer: boolean) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><CatalogAssistant customer={customer} /></QueryClientProvider>);
}
async function quote() {
  fireEvent.click(screen.getByRole("button", { name: "المساعد الذكي" }));
  fireEvent.change(screen.getByPlaceholderText("اكتب سؤالك…"), { target: { value: "أريد منظومة" } });
  fireEvent.click(screen.getByRole("button", { name: "إرسال" }));
  await screen.findByRole("button", { name: "عرض السعر" });
}
it("does not show the quote until clicked and replaces its button with one file", async () => {
  mount(true); await quote();
  expect(screen.queryByRole("button", { name: "الرجوع للبداية" })).toBeNull();
  expect(screen.queryByRole("button", { name: "فتح" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "عرض السعر" }));
  const slot = screen.getByTestId("assistant-document-quote");
  await within(slot).findByRole("button", { name: "فتح" });
  expect(screen.queryByRole("button", { name: "عرض السعر" })).toBeNull();
  expect(screen.getAllByRole("button", { name: "فتح" })).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "كتالوجات المنتجات" }));
  await within(screen.getByTestId("assistant-document-catalogs")).findByRole("button", { name: "فتح" });
  expect(screen.queryByRole("button", { name: "كتالوجات المنتجات" })).toBeNull();
});
it("customer studies show the confirmation link without exposing a downloadable file", async () => {
  mount(true); await quote();
  fireEvent.click(screen.getByRole("button", { name: "دراسة الأداء السنوي" }));
  const link = await screen.findByRole("link", { name: "إشعار وتأكيد الطلب عبر واتساب" });
  expect(new URL(link.getAttribute("href")!).searchParams.get("text")).toContain("ACTES-Q-123");
  expect(fake.download).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "فتح" })).toBeNull();
});
it("loads a clicked document in its own card without a new user message", async () => {
  let finish!: (value: { ready: boolean; code: string }) => void;
  fake.prepare.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  const view = mount(true); await quote();
  const messagesBefore = view.container.querySelectorAll("div.bg-primary.text-primary-foreground").length;
  const slot = screen.getByTestId("assistant-document-quote");
  fireEvent.click(within(slot).getByRole("button", { name: "عرض السعر" }));
  expect(within(slot).getByRole("status")).toHaveTextContent("جارٍ تجهيز عرض السعر");
  expect(within(slot).getByRole("button")).toBeDisabled();
  expect(view.container.querySelectorAll(".animate-spin")).toHaveLength(1);
  expect(view.container.querySelectorAll("div.bg-primary.text-primary-foreground")).toHaveLength(messagesBefore);
  await act(async () => { finish({ ready: true, code: "DOC-0123456789ABCDEF0123" }); });
  await within(slot).findByRole("button", { name: "فتح" });
  expect(screen.queryByRole("status")).toBeNull();
  expect(view.container.querySelectorAll("div.bg-primary.text-primary-foreground")).toHaveLength(messagesBefore);
});
it("outside the customer path studies open as files instead of WhatsApp links", async () => {
  mount(false); await quote();
  fireEvent.click(screen.getByRole("button", { name: "مخطط SLD" }));
  const slot = screen.getByTestId("assistant-document-sld");
  fireEvent.click(await within(slot).findByRole("button", { name: "فتح" }));
  expect(screen.getByText("معاينة PDF")).toBeVisible();
  expect(screen.queryByRole("link", { name: "إشعار وتأكيد الطلب عبر واتساب" })).toBeNull();
});
it("preserves independent histories when switching active assistant contexts", async () => {
  const client = new QueryClient();
  const ui = (customerActive: boolean) => <QueryClientProvider client={client}><CatalogAssistant customer active={customerActive} /><CatalogAssistant active={!customerActive} /></QueryClientProvider>;
  const view = render(ui(false)); await quote();
  view.rerender(ui(true));
  fireEvent.click(screen.getByRole("button", { name: "المساعد الذكي" }));
  expect(screen.queryByRole("button", { name: "عرض السعر" })).toBeNull();
  view.rerender(ui(false));
  fireEvent.click(screen.getByRole("button", { name: "المساعد الذكي" }));
  expect(screen.getByRole("button", { name: "عرض السعر" })).toBeVisible();
});
