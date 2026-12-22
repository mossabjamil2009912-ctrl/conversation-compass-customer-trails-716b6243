import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { prepareCustomerDocument, finishCustomerDocument, downloadCustomerDocument } from "@/lib/customer-documents.functions";
import { DOCUMENT_KINDS, DOCUMENT_LABELS, documentFilename, type DocumentKind } from "@/lib/customer-documents";
import { useBackLayer } from "@/lib/use-back-layer";
import { PdfView } from "@/components/PdfView";
import { assistantDelivery, assistantRequestLink, assistantRequestNotice } from "@/lib/assistant-presentation";
export function CustomerDocumentActions({ pw,hasSpec,ensureQuote,name,daily,loads }: {
  pw:string;hasSpec:boolean;ensureQuote?:((name:string)=>Promise<string>)|undefined;name:string;daily:number|null;loads:number[]|null;
}) {
  const prepare=useServerFn(prepareCustomerDocument),finish=useServerFn(finishCustomerDocument),download=useServerFn(downloadCustomerDocument);
  const [open,setOpen]=useState<DocumentKind|null>(null);
  const [customerName,setCustomerName]=useState(name === "Customer" ? "" : name);
  const request=useMutation({mutationFn:async (kind:DocumentKind) => {
    if (!ensureQuote) throw new Error("احفظ عرض السعر أولاً");
    const quoteId=await ensureQuote(customerName.trim() || "عميل ACTES");
    const result=await prepare({data:{pw,quoteId,kind,daily,loads}});
    if (assistantDelivery(true,kind) === "whatsapp") {
      return { delivery: "whatsapp" as const, notice: assistantRequestNotice(kind), whatsapp: assistantRequestLink(kind,result.quoteNo,result.code) };
    }
    if (!result.ready) {
      let bytes:Uint8Array;
      if (result.layout==="flow") {
        const {vectorFlowPdf}=await import("@/lib/dom-pdf");
        bytes=await vectorFlowPdf(result.html,{width:760,root:".qt",breakAt:".qt tr",mx:10,my:8});
      } else {
        const {htmlPagesToPdf}=await import("@/lib/html-pdf");
        bytes=await htmlPagesToPdf(result.html);
      }
      const uploaded=await supabase.storage.from("customer-documents").uploadToSignedUrl(result.path,result.uploadToken,new Blob([bytes as BlobPart],{type:"application/pdf"}),{contentType:"application/pdf"});
      if (uploaded.error) throw uploaded.error;
      await finish({data:{pw,code:result.code}});
    }
    const file=await download({data:{pw,code:result.code}});
    const response=await fetch(file.url);
    if (!response.ok) throw new Error("تعذر تنزيل الملف؛ حاول مجدداً");
    const blob=await response.blob();
    return { delivery: "inline" as const, ...result,url:file.url,blob };
  }});
  const close=() => {if (!request.isPending) {setOpen(null);request.reset();}};
  useBackLayer(open!==null,close);
  return <>
    {DOCUMENT_KINDS.filter((kind)=>hasSpec || ["quote","catalogs"].includes(kind)).map((kind)=><button key={kind} type="button" className="rounded-xl border px-3 py-3 text-sm font-bold" onClick={()=>{request.reset();setOpen(kind);if(["quote","catalogs"].includes(kind) || customerName.trim().length >= 2) request.mutate(kind);}}>{DOCUMENT_LABELS[kind]}</button>)}
    {open && <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-2 sm:p-6"><section role="dialog" aria-modal="true" aria-label={DOCUMENT_LABELS[open]} dir="rtl" className={`flex w-full flex-col overflow-hidden rounded-xl bg-card text-center shadow-xl h-[95dvh] max-w-6xl`}>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border p-3"><h2 className="text-base font-bold">{DOCUMENT_LABELS[open]}</h2><button type="button" onClick={close} disabled={request.isPending} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">إغلاق</button></div>
      {!request.isPending && !request.data && !request.error && <form className="flex flex-col gap-3" onSubmit={(e)=>{e.preventDefault();if(customerName.trim().length >= 2) request.mutate(open);}}>
        <label className="text-sm">اسم العميل<input aria-label="اسم العميل" autoFocus required minLength={2} maxLength={120} value={customerName} onChange={(e)=>setCustomerName(e.target.value)} className="mt-2 h-12 w-full rounded-xl border bg-background px-3 text-center" /></label>
        <button type="submit" className="rounded-xl bg-primary px-3 py-3 text-sm font-bold text-primary-foreground">تجهيز الملف</button>
      </form>}
      {request.isPending && <p role="status">جارٍ تجهيز الملف من عرض السعر الخاص بك…</p>}
      {request.error && <p role="alert" className="text-sm text-destructive">{request.error instanceof Error?request.error.message:"تعذر تجهيز الملف؛ حاول مجدداً"}</p>}
      {request.data?.delivery === "whatsapp" && <div className="mx-auto flex max-w-lg flex-col gap-4 p-5">
        <p className="text-sm leading-7">{request.data.notice}</p>
        <a href={request.data.whatsapp} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-primary px-3 py-3 text-sm font-bold text-primary-foreground">إشعار وتأكيد الطلب عبر واتساب</a>
      </div>}
      {request.data?.delivery === "inline" && <div className="flex min-h-0 flex-1 flex-col"><PdfView url={request.data.url} autoRotate={false} filename={documentFilename(open)} pw={pw} /></div>}
    </section></div>}
  </>;
}
