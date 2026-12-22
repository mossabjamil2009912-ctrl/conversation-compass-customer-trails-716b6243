import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { brandOf, contextualCatalogText, nextProductReference, productModel, isTechnicalQuestion } from "@/lib/catalog-pick";
import { AssistantFileCard, type AssistantFile } from "./AssistantFileCard";
import { assistantDelivery, assistantRequestLink, assistantRequestNotice, CUSTOMER_PRICE_NOTICE, isIndividualPriceQuestion } from "@/lib/assistant-presentation";
import { talkQuote } from "@/lib/assistant-quote.functions";
import { prepareAssistantDocument, finishAssistantDocument, downloadAssistantDocument } from "@/lib/assistant-documents.functions";
import { assistantDocumentIntent } from "@/lib/assistant-document-intent";
import { DOCUMENT_KINDS, DOCUMENT_LABELS, type DocumentKind } from "@/lib/customer-documents";
import { wantsQuote, wantsStudy } from "@/lib/assistant-quote-flow";
import { AssistantQuoteStep } from "./AssistantQuoteStep";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  FileText,
  Loader2,
  Mic,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { PdfView } from "@/components/PdfView";
import { findCatalogFile } from "@/lib/catalogs.functions";
import { useBackLayer } from "@/lib/use-back-layer";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import logoAsset from "@/assets/actes-logo.png.local.json";
const logo = logoAsset.url;
import { useAssistantVoice } from "@/hooks/use-assistant-voice";
import { isFaultQuestion } from "@/lib/assistant-faults";
import { fetchWithQuoteSession } from "@/lib/quote-session-transport";
import { rememberedAdmin } from "@/lib/remembered-admin";
import { Button } from "@/components/ui/button";
import { splitSearchAnswer, prefersProductResearch } from "@/lib/assistant-search";

type Msg = {
  role: "user" | "assistant";
  content: string;
  file?: { title: string; url: string | null; media_type: string; blob?: Blob };
  quote?: Awaited<ReturnType<typeof talkQuote>>;
  whatsapp?: string;
  retryDocument?: DocumentKind;
};

export const OPEN_ASSISTANT_EVENT = "actes:open-assistant";

const SUGGEST = ["ما مواصفات سوليس 50؟", "ما حالة محطتي الآن؟", "كيف أربط رقم العميل بالمحطة؟"];

/** Floating smart assistant for the catalogs: short, direct answers from the catalogs. */
export function CatalogAssistant({
  launcher,
  side = "left",
  customer = false,
  active = true,
}: { launcher?: (open: () => void) => ReactNode; side?: "left" | "right"; customer?: boolean; active?: boolean } = {}) {
  const quoteTurn = useServerFn(talkQuote);
  const catalogTurn = useServerFn(findCatalogFile);
  const catalogMutation = useMutation({ mutationFn: catalogTurn });
  const quoteMutation = useMutation({ mutationFn: quoteTurn });
  const prepareDocument = useServerFn(prepareAssistantDocument);
  const finishDocument = useServerFn(finishAssistantDocument);
  const downloadDocument = useServerFn(downloadAssistantDocument);
  const prepareMutation = useMutation({ mutationFn: prepareDocument });
  const finishMutation = useMutation({ mutationFn: finishDocument });
  const downloadMutation = useMutation({ mutationFn: downloadDocument });
  const productReferenceRef = useRef("");
  const [quoteToken, setQuoteToken] = useState<string>();
  const [documents, setDocuments] = useState<Record<string, Partial<Record<DocumentKind, { file?: AssistantFile; whatsapp?: string; notice?: string }>>>>({});
  const [open, setOpen] = useState(false);
  const [viewing, setViewing] = useState<{ title: string; url: string; media_type: string } | null>(
    null,
  );
  useBackLayer(open, closeAssistant);
  useBackLayer(Boolean(open && viewing), () => setViewing(null));
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingDocument, setPendingDocument] = useState<{ token: string; kind: DocumentKind } | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const assistantVoice = useAssistantVoice();
  const [transcriptNotice, setTranscriptNotice] = useState("");
  const lastSpoken = useRef(-1);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pendingDocument) endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);
  useEffect(() => {
    if (!launcher || !active) return;
    const on = () => setOpen(true);
    window.addEventListener(OPEN_ASSISTANT_EVENT, on);
    return () => window.removeEventListener(OPEN_ASSISTANT_EVENT, on);
  }, [launcher, active]);
  useEffect(() => { if (!active) closeAssistant(); }, [active]);
  useEffect(() => {
    if (!open || busy || viewing) return;
    const index = msgs.length - 1;
    const latest = msgs[index];
    if (index <= lastSpoken.current || latest?.role !== "assistant" || !latest.content) return;
    lastSpoken.current = index;
    assistantVoice.speak(splitSearchAnswer(latest.content).text);
  }, [msgs, busy, open, viewing]);

  function closeAssistant() {
    assistantVoice.close();
    lastSpoken.current = msgs.length - 1;
    setTranscriptNotice(""); setViewing(null); setOpen(false);
  }
  async function sendRecording() {
    const result = await assistantVoice.convert();
    if (!result) return;
    if (result.unclear) {
      setInput(result.text);
      setTranscriptNotice("هذا ما سمعته، لكن بعض الكلمات أو الأرقام غير واضحة. راجع النص وعدّله ثم اضغط إرسال.");
      return;
    }
    assistantVoice.discard();
    setTranscriptNotice("");
    await send(result.text, true);
  }

  function openFile(file: AssistantFile) {
    if (file.url) setViewing({ title: file.title, url: file.url, media_type: file.media_type });
  }

  async function requestDocument(token: string, kind: DocumentKind, quoteNumber?: string) {
    if (busy) return;
    setPendingDocument({ token, kind });
    setBusy(true);
    try {
      await deliverDocument(token, kind, quoteNumber);
    } finally {
      setPendingDocument(null);
      setBusy(false);
    }
  }

  async function deliverDocument(token: string, kind: DocumentKind, quoteNumber?: string) {
    const cached = documents[token]?.[kind];
    if (cached) { if (cached.file) openFile(cached.file); return; }
    try {
      const prep = await prepareMutation.mutateAsync({ data: { token, kind } });
      if (!prep.ready) {
        let bytes: Uint8Array;
        if (prep.layout === "flow") {
          const { vectorFlowPdf } = await import("@/lib/dom-pdf");
          bytes = await vectorFlowPdf(prep.html, { width: 760, root: ".qt", breakAt: ".qt tr", mx: 10, my: 8 });
        } else {
          const { htmlPagesToPdf } = await import("@/lib/html-pdf");
          bytes = await htmlPagesToPdf(prep.html);
        }
        const { supabase } = await import("@/integrations/supabase/client");
        const upload = await supabase.storage.from("customer-documents").uploadToSignedUrl(prep.path, prep.uploadToken, new Blob([bytes as BlobPart], { type: "application/pdf" }), { contentType: "application/pdf" });
        if (upload.error) throw new Error("تعذر رفع الملف؛ أعد المحاولة دون تغيير عرض السعر.");
        await finishMutation.mutateAsync({ data: { token, code: prep.code } });
      }
      const quoteNo = prep.quoteNo || quoteNumber || msgs.find((m) => m.quote?.token === token)?.quote?.quoteNo || token;
      const slot = assistantDelivery(customer, kind) === "whatsapp"
        ? { whatsapp: assistantRequestLink(kind, quoteNo, prep.code), notice: assistantRequestNotice(kind) }
        : { file: { title: DOCUMENT_LABELS[kind], url: (await downloadMutation.mutateAsync({ data: { token, code: prep.code } })).url, media_type: "pdf" } };
      setDocuments((previous) => ({ ...previous, [token]: { ...previous[token], [kind]: slot } }));

    } catch (error) {
      console.error("assistant document", kind, error);
      setMsgs((m) => [...m, { role: "assistant", content: `تعذر تجهيز ${DOCUMENT_LABELS[kind]}. ${error instanceof Error && /[\u0600-\u06ff]/.test(error.message) ? error.message : "حاول مجدداً؛ عرض السعر وإجاباتك محفوظة."}`, retryDocument: kind }]);
    }
  }

  async function send(text: string, voice = false, option?: string) {
    const q = text.trim();
    if (!q || busy || assistantVoice.recording || assistantVoice.converting) return;
    assistantVoice.stop();
    assistantVoice.discard();
    setTranscriptNotice("");
    const next: Msg[] = [...msgs, { role: "user", content: q }];
    setMsgs(next);
    setInput("");
    setBusy(true);
    try {
      if (customer && isIndividualPriceQuestion(q)) {
        setMsgs((m) => [...m, { role: "assistant", content: CUSTOMER_PRICE_NOTICE }]);
        return;
      }
      const documentKind = assistantDocumentIntent(q);
      if (documentKind && quoteToken) {
        if (documentKind === "study-choice") {
          setMsgs((m) => [...m, { role: "assistant", content: "أي دراسة تريد لهذه المنظومة: دراسة الأداء السنوي أم دراسة الجدوى الاقتصادية؟" }]);
        } else await deliverDocument(quoteToken, documentKind);
        return;
      }
      const previous =
        productReferenceRef.current ||
        msgs.filter((m) => m.role === "user" && brandOf(m.content)).at(-1)?.content ||
        msgs.filter((m) => m.role === "user").at(-1)?.content;
      const resolved = contextualCatalogText(q, previous);
      productReferenceRef.current = nextProductReference(q, previous);
      const fault = isFaultQuestion(q) || (msgs.some((m) => m.role === "user" && isFaultQuestion(m.content)) && /^(?:موديل|الموديل|نفس|SUN|RHI|S[56]|SUN2000|SPH|MIN|MOD|GW)/i.test(q));
      const f = fault || prefersProductResearch(q) ? null : await catalogMutation.mutateAsync({ data: { text: resolved, ...(previous ? { previous } : {}) } });
      if (f) {
        if (f.kind === "one") productReferenceRef.current = `كتالوج ${f.title}`;
        const reply: Msg =
          f.kind === "one"
            ? {
                role: "assistant",
                content: f.url
                  ? `تفضل، **${f.title}**:`
                  : `**${f.title}** — الملف غير متاح حالياً.`,
                file: { title: f.title, url: f.url, media_type: f.media_type },
                
              }
            : f.kind === "ask"
              ? {
                  role: "assistant",
                  content: `حدد الموديل أو القدرة المطلوبة. المتوفر:\n${f.options
                    .slice(0, 12)
                    .map((o) => `- ${o}`)
                    .join("\n")}`,
                }
              : {
                  role: "assistant",
                  content: f.options.length
                    ? `لا يوجد ملف مطابق${f.kw ? ` للقدرة ${f.kw}` : ""}. المتوفر:\n${f.options
                        .slice(0, 12)
                        .map((o) => `- ${o}`)
                        .join("\n")}`
                    : "لم أتمكن من تحديد الكتالوج بدقة. اكتب الموديل أو أرسل اسمه كما يظهر على الجهاز؛ لن أختار ملفاً لمنتج مختلف.",
                };
        setMsgs((m) => [...m, reply]);
        return;
      }
      let followup: Awaited<ReturnType<typeof talkQuote>> | undefined;
      if (!fault && !isTechnicalQuestion(q) && (option || wantsQuote(q) || wantsStudy(q) || quoteToken)) {
        const r = await quoteMutation.mutateAsync({
          data: {
            ...(quoteToken ? { token: quoteToken } : {}),
            text: q,
            history: msgs
              .slice(-16)
              .map(({ role, content }) => ({ role, content: content.slice(0, 2000) })),
            ...(option ? { option } : {}),
          },
        });
        setQuoteToken(r.token);
        if (r.productReference) productReferenceRef.current = r.productReference;
        followup = r;
        if (r.handled) {

          setMsgs((m) => [
            ...m,
            {
              role: "assistant",
              content: r.result.step.terminal && !r.clarification
                ? (("reply" in r && typeof r.reply === "string" ? r.reply : "") || "عرض منظومتك جاهز. اختر الملف المطلوب أدناه.")
                : r.clarification || ("reply" in r && typeof r.reply === "string" ? r.reply : "") ||
                  [r.result.error, r.result.step.title, r.result.step.description]
                    .filter(Boolean)
                    .join("\n"),
              ...(!r.clarification ? { quote: r } : {}),

            },
          ]);
          if (r.result.step.terminal && documentKind && documentKind !== "study-choice") await deliverDocument(r.token, documentKind, r.quoteNo ?? undefined);
          return;
        }
      }
      const password = customer ? null : rememberedAdmin();
      const r = await fetchWithQuoteSession("/api/public/catalog-assistant", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(password ? { "x-actes-assistant-password": password } : {}),
        },
        body: JSON.stringify({
          productReference: productReferenceRef.current,
          messages: next.slice(-16).map(({ role, content }) => ({ role, content })),
        }),
      });
      if (!r.ok || !r.body) throw new Error();
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let out = "";
      setMsgs((m) => [...m, { role: "assistant", content: "" }]);
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        out += dec.decode(value, { stream: true });
        const t = out;
        setMsgs((m) => {
          const c = [...m];
          c[c.length - 1] = {
            role: "assistant",
            content: t,
            ...(followup && !followup.result.step.terminal ? { quote: followup } : {}),
          };
          return c;
        });
      }
      // A single named model in a technical answer becomes the referent of «كتالوجها».
      const models = [...new Set((out.match(/\buf\s*5000\b|\bfb-l-[\d.]+(?:-pro|-pk)?\b|(?:fidus|فيدوس)(?:\s+(?:plus|pro|بلس|برو))?/gi) ?? []).map((s) => productModel(s)).filter(Boolean))];
      if (!isTechnicalQuestion(q) && models.length === 1 && models[0])
        productReferenceRef.current = `${brandOf(productReferenceRef.current) ?? "pylontech"} ${models[0]}`;
      // Side questions keep the quote controls without mechanically repeating its questionnaire.

    } catch (error) {
      setMsgs((m) => [
        ...m,
        {
          role: "assistant",
          content: navigator.onLine
            ? error instanceof Error && /[\u0600-\u06ff]/.test(error.message)
              ? error.message
              : "عذراً، تعذر إكمال الطلب. حاول مرة أخرى دون فقد إجاباتك."
            : "المساعد يحتاج اتصالاً بالإنترنت.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  if (!active) return null;
  if (!open) {
    if (launcher) return <>{launcher(() => setOpen(true))}</>;
    return (
      <button
        onClick={() => setOpen(true)}
        aria-label="المساعد الذكي"
        className="fixed bottom-5 left-5 z-40 flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-[3px] border-foreground bg-card p-1.5 shadow-lg ring-2 ring-primary/40 ring-offset-2 ring-offset-background transition-transform hover:scale-105"
      >
        <span className="logo-fx h-full w-full">
          <img src={logo} alt="ACTES" className="h-full w-full object-contain" />
        </span>
      </button>
    );
  }

  return (
    <div
      dir="rtl"
      className={`fixed z-50 flex flex-col overflow-hidden rounded-2xl border-[3px] border-[#d71920] [border-block-end-color:#1d4ed8] [border-inline-start-color:#1d4ed8] bg-background text-foreground shadow-2xl ${viewing ? "inset-2 sm:inset-x-6 sm:inset-y-6 sm:mx-auto sm:max-w-6xl" : `inset-x-[40px] bottom-3 h-[min(calc(78vh+76px),calc(100dvh-24px))] sm:inset-x-auto ${side === "right" ? "sm:right-5" : "sm:left-5"} sm:w-[324px]`}`}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 bg-ink px-3 py-2 text-ink-foreground">
        <div className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
          <span className="logo-fx shrink-0">
            <img src={logo} alt="" className="h-7 w-7 rounded-full bg-card object-contain p-0.5" />
          </span>
          <span className="truncate">المساعد الذكي</span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => assistantVoice.toggleMute()}
          aria-label={assistantVoice.muted ? "تشغيل الصوت" : "إيقاف الصوت"}
          aria-pressed={assistantVoice.muted}
          title={assistantVoice.muted ? "تشغيل الصوت" : "إيقاف الصوت"}
          className="h-8 w-8 shrink-0 text-ink-foreground hover:bg-ink-foreground/20 hover:text-ink-foreground"
        >
          {assistantVoice.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={closeAssistant}
          aria-label="إغلاق المساعد"
          title="إغلاق المساعد"
          className="shrink-0 border border-ink-foreground/30 bg-ink-foreground/10 text-ink-foreground hover:bg-ink-foreground/20 hover:text-ink-foreground"
        >
          <X />
        </Button>
      </div>
      {viewing && (
        <div className="flex shrink-0 items-center gap-2 border-b border-border bg-muted px-3 py-1.5">
          <FileText className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate text-xs font-semibold" title={viewing.title}>
            {viewing.title}
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setViewing(null)}
            aria-label="إغلاق الملف والعودة للمحادثة"
            title="إغلاق الملف والعودة للمحادثة"
            className="shrink-0"
          >
            <X />
          </Button>
        </div>
      )}
      {viewing && (
        <div className="flex min-h-0 flex-1 flex-col">
          {viewing.media_type === "youtube" ? (
            <iframe
              src={viewing.url}
              title={viewing.title}
              allowFullScreen
              className="aspect-video w-full border-0"
            />
          ) : viewing.media_type === "video" ? (
            <video src={viewing.url} controls playsInline className="aspect-video w-full" />
          ) : (
            <PdfView url={viewing.url} autoRotate={false} filename={`${viewing.title}.pdf`} />
          )}
        </div>
      )}
      <div className={`flex-1 space-y-3 overflow-y-auto p-3 ${viewing ? "hidden" : ""}`}>
        {msgs.length === 0 && (
          <div className="space-y-3 pt-4 text-center">
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGEST.map((s) => (
                <button
                  key={s}
                  onClick={() => void send(s)}
                  className="rounded-full border border-border bg-card px-3 py-1.5 text-xs hover:border-primary"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) => {
          const answer = splitSearchAnswer(m.content);
          return (
          <div
            key={i}
            data-testid={
              i === msgs.length - 1 && m.role === "assistant"
                ? "assistant-latest-response"
                : undefined
            }
            className={`flex ${m.role === "user" ? "justify-start" : "justify-end"}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-3 py-2 text-sm leading-relaxed ${m.role === "user" ? "bg-primary text-primary-foreground" : "border border-border bg-card"}`}
            >
              {m.role === "assistant" ? (
                <>
                  <div className="prose-sm [&_strong]:font-bold [&_table]:my-1 [&_table]:w-full [&_td]:border [&_td]:border-border [&_td]:px-1.5 [&_th]:border [&_th]:border-border [&_th]:px-1.5 [&_ul]:list-disc [&_ul]:pr-4">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{answer.text || "…"}</ReactMarkdown>
                  </div>
                  {answer.evidence && (
                    <div className="mt-3 space-y-2 border-t border-border pt-2" aria-label="مصادر البحث">
                      {answer.evidence.sources.length > 0 && <p className="font-semibold">مصادر البحث</p>}
                      {answer.evidence.sources.map((source) => (
                        <a key={source.uri} href={source.uri} target="_blank" rel="noopener noreferrer" className="block break-words text-primary underline">{source.title}</a>
                      ))}
                      {answer.evidence.suggestions && (
                        <iframe title="اقتراحات بحث Google" srcDoc={answer.evidence.suggestions} sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" className="h-40 w-full border-0" />
                      )}
                    </div>
                  )}
                  {m.quote && i === msgs.length - 1 && (
                    <AssistantQuoteStep
                      key={m.quote.result.step.id}
                      result={m.quote.result}
                      draft={m.quote.draft}
                      disabled={busy}
                      onAnswer={(text, option) => {
                        void send(text, false, option);
                      }}
                    />
                  )}
                  {m.whatsapp && (
                    <a
                      className="mt-2 block rounded-lg bg-primary px-3 py-2 text-center text-primary-foreground"
                      href={m.whatsapp}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      مراسلة فريق ACTES عبر واتساب
                    </a>
                  )}
                  {m.file && <AssistantFileCard file={m.file} onOpen={openFile} />}
                  {m.quote?.result.step.terminal && <div className="mt-2 flex flex-col gap-2">
                    {DOCUMENT_KINDS.map((kind) => {
                      const token = m.quote!.token;
                      const slot = documents[token]?.[kind];
                      const loading = pendingDocument?.token === token && pendingDocument.kind === kind;
                      return <div key={kind} data-testid={`assistant-document-${kind}`}>
                        {slot?.file ? <AssistantFileCard file={slot.file} onOpen={openFile} /> : slot?.whatsapp ? <>
                          <p className="mb-2 text-sm leading-relaxed">{slot.notice}</p>
                          <a className="block rounded-lg bg-primary px-3 py-2 text-center text-primary-foreground" href={slot.whatsapp} target="_blank" rel="noopener noreferrer">إشعار وتأكيد الطلب عبر واتساب</a>
                        </> : <Button className="w-full" variant="outline" disabled={busy} aria-busy={loading} onClick={() => void requestDocument(token, kind, m.quote?.quoteNo ?? undefined)}>
                          {loading && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-primary" />}
                          {loading ? <span role="status">جارٍ تجهيز {DOCUMENT_LABELS[kind]}…</span> : DOCUMENT_LABELS[kind]}
                        </Button>}
                      </div>;
                    })}
                  </div>}
                  {m.retryDocument && <Button className="mt-2 w-full" variant="outline" disabled={busy} onClick={() => { if (quoteToken) void requestDocument(quoteToken, m.retryDocument!); }}>إعادة تجهيز {DOCUMENT_LABELS[m.retryDocument]}</Button>}

                </>
              ) : (
                m.content
              )}
            </div>
          </div>
        ); })}
        {busy && !pendingDocument && (
          <div className="flex justify-end">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        )}
        <div ref={endRef} />
      </div>
      {!viewing && <div className="shrink-0 border-t border-border px-3 py-2 text-xs">
        {assistantVoice.playing && <span role="status">جارٍ قراءة الإجابة…</span>}
        {assistantVoice.audioError && <p role="alert" className="mt-1 text-destructive">{assistantVoice.audioError}
          <button type="button" className="mx-2 underline" onClick={() => assistantVoice.enableAndPlay(splitSearchAnswer(msgs.filter((m) => m.role === "assistant").at(-1)?.content ?? "").text)}>تشغيل الصوت مجدداً</button>
        </p>}
        {assistantVoice.recordError && <p role="alert" className="mt-1 text-destructive">{assistantVoice.recordError}</p>}
        {transcriptNotice && <p role="status" className="mt-1">{transcriptNotice}</p>}
        {assistantVoice.recording && <div role="status" className="mt-2 flex items-center gap-2">
          <span>جارٍ التسجيل: {assistantVoice.seconds} ثانية</span>
          <Button type="button" size="sm" variant="outline" onClick={assistantVoice.finishRecording}>إنهاء التسجيل</Button>
          <button type="button" onClick={assistantVoice.cancelRecording}>إلغاء التسجيل</button>
        </div>}
        {assistantVoice.take && <div className="mt-2 space-y-2">
          <audio controls src={assistantVoice.take.url} aria-label="معاينة التسجيل" className="w-full" />
          <p>بالضغط على إرسال التسجيل، يُرسل صوتك إلى Google لفهمه. لا نحفظ التسجيل في ملفات التطبيق.</p>
          <div className="flex gap-2">
            <Button type="button" size="sm" disabled={busy || assistantVoice.converting} onClick={() => void sendRecording()}>{assistantVoice.converting ? "جارٍ فهم التسجيل…" : "إرسال التسجيل"}</Button>
            <Button type="button" size="sm" variant="outline" onClick={assistantVoice.cancelRecording}>حذف التسجيل</Button>
          </div>
        </div>}
      </div>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        className={`${viewing ? "hidden" : "flex"} shrink-0 items-center gap-2 border-t border-border p-2`}
      >
        <Button
          type="button"
          size="icon"
          variant={assistantVoice.recording ? "destructive" : "secondary"}
          onClick={() => assistantVoice.recording ? assistantVoice.finishRecording() : void assistantVoice.startRecording()}
          disabled={busy || assistantVoice.converting || Boolean(assistantVoice.take)}
          aria-label={assistantVoice.recording ? "إنهاء التسجيل" : "تحدث"}
          title={assistantVoice.recording ? "إنهاء التسجيل" : "تحدث"}
          className="shrink-0 rounded-full"
        >
          {assistantVoice.recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </Button>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={assistantVoice.recording ? "أستمع…" : "اكتب سؤالك…"}
          className="min-w-0 flex-1 rounded-full border border-border bg-card px-4 py-2.5 text-sm outline-none focus:border-primary"
        />
        <button
          type="submit"
          disabled={!input.trim() || busy || assistantVoice.recording || assistantVoice.converting}
          aria-label="إرسال"
          className="rounded-full bg-primary p-2.5 text-primary-foreground disabled:opacity-40"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
