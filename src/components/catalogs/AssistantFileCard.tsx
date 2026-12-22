import { Download, Eye, FileText, Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { downloadBlob, shareBlob } from "@/lib/file-share";
import { a4PdfBlob } from "@/lib/a4-pdf";
import { catalogPdfUrl } from "@/lib/catalog-source";

export type AssistantFile = { title: string; url: string | null; media_type: string; blob?: Blob };
export function AssistantFileCard({ file, onOpen }: { file: AssistantFile; onOpen: (file: AssistantFile) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function fileAction(share: boolean) {
    if (!file.url) return;
    setPending(true);
    setError("");
    try {
      let blob = file.blob;
      if (!blob) {
        const response = await fetch(catalogPdfUrl(file.url));
        if (!response.ok) throw new Error("تعذر جلب الملف");
        blob = await response.blob();
      }
      const a4 = file.media_type === "pdf" ? await a4PdfBlob(blob) : blob;
      if (share) await shareBlob(a4, `${file.title}.pdf`);
      else downloadBlob(a4, `${file.title}.pdf`);
    } catch {
      setError("تعذر تجهيز الملف على مقاس A4؛ حاول مجدداً");
    } finally {
      setPending(false);
    }
  }
  return <div className="mt-2 rounded-xl border border-border bg-background p-2">
    <div className="mb-2 flex items-center gap-2 text-xs font-semibold">
      <FileText className="h-4 w-4 shrink-0 text-primary" /><span className="line-clamp-2">{file.title}</span>
    </div>
    {file.url ? <div className="flex gap-2">
      <Button size="sm" onClick={() => onOpen(file)} className="flex-1 gap-1"><Eye className="h-3.5 w-3.5" />فتح</Button>
      {file.blob && <Button size="sm" variant="outline" disabled={pending} aria-label="مشاركة الملف" onClick={() => void fileAction(true)}><Share2 className="h-3.5 w-3.5" /></Button>}
      {file.media_type === "pdf" ? <Button size="sm" variant="outline" disabled={pending} onClick={() => void fileAction(false)} className="flex-1 gap-1"><Download className="h-3.5 w-3.5" />{pending ? "جارٍ التجهيز…" : "تحميل"}</Button> : file.media_type !== "youtube" && <a href={file.url} download={`${file.title}.${file.media_type === "video" ? "mp4" : "pdf"}`} className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-border px-2 py-1.5 text-xs"><Download className="h-3.5 w-3.5" />تحميل</a>}
    </div> : <p className="text-xs text-muted-foreground">الملف غير متاح حالياً</p>}
    {error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
  </div>;
}