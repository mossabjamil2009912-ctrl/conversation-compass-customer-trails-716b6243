import { useEffect, useState } from "react";
import { Download, Share2, Printer, Loader2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { sendOfficePrint } from "@/lib/office-print.functions";
import { downloadBlob, shareBlob } from "@/lib/file-share";
import { a4PdfBlob } from "@/lib/a4-pdf";

/** Shared file controls for every document viewer. */
export function FileActions({
  blob,
  name,
  error,
  onPrint,
  pw = "",
  compact = false,
}: {
  blob: Blob | null | undefined;
  name: string;
  error?: string | null | undefined;
  onPrint?: (() => void) | undefined;
  pw?: string | undefined;
  compact?: boolean;
}) {
  const [msg, setMsg] = useState<string | null>(null);
  const send = useServerFn(sendOfficePrint);
  const job = useMutation({ mutationFn: (file: Blob) => {
    const data = new FormData();
    data.append("file", file, name);
    data.append("pw", pw);
    return send({ data });
  }, retry: false });
  const [prepared, setPrepared] = useState<{ source: Blob; blob: Blob } | null>(null);
  const [prepareError, setPrepareError] = useState("");
  useEffect(() => {
    let dead = false;
    setPrepareError("");
    if (blob) {
      const result = /pdf/i.test(blob.type) || /\.pdf$/i.test(name) ? a4PdfBlob(blob) : Promise.resolve(blob);
      void result.then((file) => { if (!dead) setPrepared({ source: blob, blob: file }); })
        .catch(() => { if (!dead) setPrepareError("تعذر تجهيز الملف على مقاس A4؛ حاول إعادة فتحه"); });
    }
    return () => { dead = true; };
  }, [blob, name]);
  const readyBlob = prepared && prepared.source === blob ? prepared.blob : null;
  const ready = !!readyBlob;
  const cls =
    "flex flex-1 items-center justify-center gap-1 rounded-md py-2.5 text-sm font-bold disabled:opacity-50";
  return (
    <div className={compact ? "w-full" : "shrink-0 flex flex-col gap-1 border-t p-2"}>
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            if (readyBlob) {
              downloadBlob(readyBlob, name);
              setMsg(null);
            }
          }}
          className={`${cls} bg-primary text-primary-foreground`}
        >
          <Download className="h-4 w-4" />
          تحميل
        </button>
        <button type="button" disabled={!ready || job.isPending} aria-busy={job.isPending} onClick={() => {
          if (!readyBlob || job.isPending) return;
          setMsg(null);
          if (/pdf/i.test(readyBlob.type) || /\.pdf$/i.test(name)) job.mutate(readyBlob);
          else if (onPrint) onPrint();
          else printFile(readyBlob, name);
        }} className={`${cls} border border-border bg-card text-foreground`}>
          {job.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
          {job.isPending ? "جارٍ الإرسال…" : "طباعة"}
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={async () => {
            if (!readyBlob) return;
            const r = await shareBlob(readyBlob, name);
            setMsg(r === "downloaded" ? "تم تحميل الملف — أرفقه في التطبيق الذي تريده" : null);
          }}
          className={`${cls} bg-ink text-ink-foreground`}
        >
          <Share2 className="h-4 w-4" />
          مشاركة
        </button>
      </div>
      {job.isPending && <p role="status" className="text-center text-xs">جارٍ إرسال الملف إلى طابعة المكتب…</p>}
      {job.data && !job.isPending && <p role="status" className="text-center text-xs">{job.data.message}</p>}
      {job.error && <p role="alert" className="text-center text-xs text-destructive">{job.error instanceof Error ? job.error.message : "تعذر إرسال الملف إلى طابعة المكتب"}</p>}
      {error || prepareError ? (
        <p className="text-center text-xs font-semibold text-destructive">{error || prepareError}</p>
      ) : !ready ? (
        <p className="text-center text-xs text-muted-foreground">جارٍ تجهيز الملف...</p>
      ) : (
        msg && <p className="text-center text-xs font-semibold text-primary">{msg}</p>
      )}
    </div>
  );
}

function printFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const frame = document.createElement("iframe");
  frame.title = name;
  frame.style.cssText = "position:fixed;width:1px;height:1px;left:-10000px;border:0";
  frame.onload = () => {
    frame.contentWindow?.addEventListener("afterprint", () => { frame.remove(); URL.revokeObjectURL(url); }, { once: true });
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
  };
  frame.src = url;
  document.body.appendChild(frame);
}
