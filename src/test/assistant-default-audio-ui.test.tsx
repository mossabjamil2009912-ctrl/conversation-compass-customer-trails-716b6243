import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const fake = vi.hoisted(() => ({ speak: vi.fn(), stop: vi.fn(), talk: vi.fn(), fetch: vi.fn(), catalog: vi.fn(), mute: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/assistant-quote.functions", () => ({ talkQuote: fake.talk }));
vi.mock("@/lib/assistant-documents.functions", () => ({ prepareAssistantDocument: vi.fn(), downloadAssistantDocument: vi.fn(), finishAssistantDocument: vi.fn() }));
vi.mock("@/lib/catalogs.functions", () => ({ findCatalogFile: fake.catalog }));
vi.mock("@/lib/quote-session-transport", () => ({ fetchWithQuoteSession: fake.fetch }));
vi.mock("@/lib/use-back-layer", () => ({ useBackLayer: vi.fn() }));
vi.mock("@/hooks/use-assistant-voice", () => ({ useAssistantVoice: () => ({ muted: false, playing: false, audioError: "", stop: fake.stop, speak: fake.speak, toggleMute: fake.mute, enableAndPlay: vi.fn(), recording: false, seconds: 0, take: null, converting: false, recordError: "", startRecording: vi.fn(), finishRecording: vi.fn(), cancelRecording: vi.fn(), discard: vi.fn(), convert: vi.fn(), close: vi.fn() }) }));
vi.mock("@/components/PdfView", () => ({ PdfView: () => <div>معاينة PDF</div> }));
import { CatalogAssistant } from "@/components/catalogs/CatalogAssistant";
beforeEach(() => { vi.clearAllMocks(); Element.prototype.scrollIntoView = vi.fn(); fake.catalog.mockResolvedValue(null); fake.fetch.mockResolvedValue(new Response("إجابة محادثة تجريبية")); });
afterEach(cleanup);
function mount(customer = false) { render(<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}><CatalogAssistant customer={customer} /></QueryClientProvider>); fireEvent.click(screen.getByRole("button", { name: "المساعد الذكي" })); }
function send(text: string) { fireEvent.change(screen.getByPlaceholderText("اكتب سؤالك…"), { target: { value: text } }); fireEvent.click(screen.getByRole("button", { name: "إرسال" })); }
const outcome = (terminal: boolean, handled = true) => ({ token: "test-token", handled, reply: terminal ? "عرض منظومتك جاهز" : "ما فاتورتك الشهرية؟", result: { step: { id: terminal ? "result" : "bill", title: "الفاتورة", terminal, options: [], fields: [] }, state: { answers: [] } }, draft: {} });
it("reads a completed written general answer once and presents stop, not Listen", async () => { mount(); send("ما مواصفات Enphase IQ8M؟"); await waitFor(() => expect(fake.speak).toHaveBeenCalledWith("إجابة محادثة تجريبية")); expect(fake.speak).toHaveBeenCalledOnce(); expect(screen.getByRole("button", { name: "إيقاف الصوت" })).toBeVisible(); expect(screen.queryByRole("button", { name: "استماع" })).toBeNull(); });
it.each([true, false])("reads quote completion/next question automatically (terminal=%s)", async (terminal) => { fake.talk.mockResolvedValue(outcome(terminal)); mount(); send("أريد منظومة"); await waitFor(() => expect(fake.speak).toHaveBeenCalledWith(terminal ? "عرض منظومتك جاهز" : "ما فاتورتك الشهرية؟")); expect(fake.speak).toHaveBeenCalledOnce(); });
it("routes fault code questions away from quote and file lookup and reads the answer", async () => { mount(); send("كود 23 في سوليس"); await waitFor(() => expect(fake.speak).toHaveBeenCalledWith("إجابة محادثة تجريبية")); expect(fake.talk).not.toHaveBeenCalled(); expect(fake.catalog).not.toHaveBeenCalled(); });
it("reads side questions after a quote without replaying the old reply", async () => { fake.talk.mockResolvedValueOnce(outcome(true)).mockResolvedValueOnce(outcome(false, false)); mount(); send("أريد منظومة"); await waitFor(() => expect(fake.speak).toHaveBeenCalledOnce()); send("ليش سألت عن الفاتورة؟"); await waitFor(() => expect(fake.speak).toHaveBeenCalledTimes(2)); expect(fake.speak.mock.calls[1]?.[0]).toBe("إجابة محادثة تجريبية"); });
it("mutes through the header icon without a footer voice notice", () => {
  mount();
  const mute = screen.getByRole("button", { name: "إيقاف الصوت" });
  const close = screen.getByRole("button", { name: "إغلاق المساعد" });
  expect(mute.parentElement).toBe(close.parentElement);
  fireEvent.click(mute);
  expect(fake.mute).toHaveBeenCalledOnce();
  expect(mute).toHaveTextContent("");
  expect(screen.queryByText("القراءة بصوت جهازك العربي، دون رصيد Lovable.")).toBeNull();
});
it("customer product price questions return the policy immediately without retrieval", async () => {
  mount(true); send("كم سعر سوليس 50؟");
  expect(await screen.findByText(/أسعار المنتجات الفردية غير متاحة/)).toBeVisible();
  expect(fake.catalog).not.toHaveBeenCalled();
  expect(fake.talk).not.toHaveBeenCalled();
  expect(fake.fetch).not.toHaveBeenCalled();
});
