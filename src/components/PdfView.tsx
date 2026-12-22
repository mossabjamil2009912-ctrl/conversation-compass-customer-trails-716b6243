import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ExternalLink, Maximize, Minimize, RotateCw, X, ZoomIn, ZoomOut } from "lucide-react";
import { FileActions } from "@/components/FileActions";
import { usePinchZoom } from "@/lib/use-pinch-zoom";
import { catalogPdfUrl } from "@/lib/catalog-source";
import { a4PdfBlob } from "@/lib/a4-pdf";
import { useDocumentFullscreen } from "@/lib/use-document-fullscreen";

// Renders every PDF page as a sharp image so phones show it inline.
// Wide pages (like the SLD) turn sideways on portrait phones to fill the screen; zoom stays crisp.
export function PdfView({ url, autoRotate = true, filename = "document.pdf", pw = "" }: { url: string; autoRotate?: boolean; filename?: string; pw?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState("");
  const [ready, setReady] = useState(false);
  const [file, setFile] = useState<{ url: string; blob: Blob } | null>(null);
  const [openUrl, setOpenUrl] = useState<{ source: Blob; url: string } | null>(null);
  const [actionError, setActionError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setActionError("");
    void fetch(catalogPdfUrl(url), { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("تعذر تحميل الملف");
      const blob = await a4PdfBlob(await response.blob());
      if (!controller.signal.aborted) setFile({ url, blob });
    }).catch(() => { if (!controller.signal.aborted) setActionError("تعذر تحميل الملف؛ حاول إعادة فتحه"); });
    return () => controller.abort();
  }, [url]);
  useEffect(() => {
    if (!file) return;
    const preparedUrl = URL.createObjectURL(file.blob);
    setOpenUrl({ source: file.blob, url: preparedUrl });
    return () => URL.revokeObjectURL(preparedUrl);
  }, [file]);
  const [rotate, setRotate] = useState<boolean | null>(autoRotate ? null : false);
  const { scroller, zoom, zoomAt } = usePinchZoom({ min: 0.4, max: 5, initial: 1 });
  const { fullscreen, toggle, exit, fullscreenStyle } = useDocumentFullscreen(scroller);
  // Zoom level the pages were last drawn for; redrawn sharp shortly after zooming stops.
  const [sharpZoom, setSharpZoom] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => setSharpZoom(zoom), 300);
    return () => clearTimeout(t);
  }, [zoom]);
  const docRef = useRef<{ url: string; doc: Promise<PDFDocumentProxy> } | null>(null);
  useEffect(() => {
    let dead = false;
    setErr("");
    setReady(false);
    if (file?.url !== url) return;
    (async () => {
      try {
        // Load the file once per url; rotating or re-rendering reuses it.
        if (docRef.current?.url !== url) {
          docRef.current = {
            url,
            doc: (async () => {
              const pdfjs = await import("pdfjs-dist");
              const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
              pdfjs.GlobalWorkerOptions.workerSrc = worker;
              return pdfjs.getDocument({
                data: new Uint8Array(await file.blob.arrayBuffer()),
                standardFontDataUrl: "/pdf-fonts/",
                useSystemFonts: false,
                disableFontFace: true,
              }).promise;
            })(),
          };
        }
        const doc = await docRef.current.doc;
        const el = box.current;
        if (!el || dead) return;
        const first = (await doc.getPage(1)).getViewport({ scale: 1 });
        const portraitScreen = window.innerHeight > window.innerWidth;
        const turn = autoRotate
          ? (rotate ?? (first.width > first.height * 1.3 && portraitScreen))
          : false;
        if (autoRotate && rotate === null) {
          setRotate(turn);
          return;
        }
        const out: HTMLCanvasElement[] = [];
        const dpr = window.devicePixelRatio || 1;
        for (let i = 1; i <= doc.numPages && !dead; i++) {
          const page = await doc.getPage(i);
          const base = page.getViewport({ scale: 1, rotation: turn ? 90 : 0 });
          // Match real screen pixels at the current zoom, capped per page to protect phone memory.
          const want = Math.max(1200, el.clientWidth * dpr);
          const maxPx = 16_000_000,
            ratio = base.height / base.width;
          const target = Math.min(want, 8000, Math.sqrt(maxPx / ratio));
          const scale = target / base.width;
          const vp = page.getViewport({ scale, rotation: turn ? 90 : 0 });
          const c = document.createElement("canvas");
          c.setAttribute("role", "img");
          c.setAttribute("aria-label", `صفحة ${i} من ملف PDF`);
          c.width = Math.floor(vp.width);
          c.height = Math.floor(vp.height);
          c.style.cssText =
            "width:100%;height:auto;display:block;margin-bottom:8px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.2)";
          await page.render({ canvasContext: c.getContext("2d")!, viewport: vp }).promise;
          out.push(c);
          // First draw: show each page as soon as it is ready instead of waiting for all.
          if (!dead && !el.querySelector("canvas")) el.replaceChildren(c);
          else if (!dead && el.contains(out[0]!)) el.appendChild(c);
        }
        // Swap in the sharp pages all at once so nothing flickers.
        if (!dead && !el.contains(out[0]!)) el.replaceChildren(...out);
        if (!dead) setReady(true);
      } catch (e) {
        if (!dead) setErr((e as Error).message);
      }
    })();
    return () => {
      dead = true;
    };
  }, [url, file, rotate, sharpZoom, autoRotate]);
  const btn =
    "flex h-9 w-9 items-center justify-center rounded-full bg-card text-foreground shadow border border-border";
  const print = () => {
    const pages = box.current?.querySelectorAll("canvas");
    if (!pages?.length || !ready) return;
    const frame = document.createElement("iframe");
    frame.title = "طباعة المستند";
    frame.style.cssText = "position:fixed;width:1px;height:1px;left:-10000px;border:0";
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (!doc || !win) { frame.remove(); return; }
    doc.title = filename;
    const style = doc.createElement("style");
    const landscape = pages[0]!.width > pages[0]!.height;
    style.textContent = `@page{size:A4 ${landscape ? "landscape" : "portrait"};margin:5mm}@page a4portrait{size:A4 portrait;margin:5mm}@page a4landscape{size:A4 landscape;margin:5mm}body{margin:0}.pdf-print-page{display:flex;align-items:center;justify-content:center;break-after:page;break-inside:avoid}.pdf-print-portrait{page:a4portrait;width:200mm;height:287mm}.pdf-print-landscape{page:a4landscape;width:287mm;height:200mm}.pdf-print-page:last-child{break-after:auto}img{display:block;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain}`;
    doc.head.appendChild(style);
    const images = Array.from(pages, (page) => {
      const image = doc.createElement("img");
      image.src = page.toDataURL("image/png");
      const sheet = doc.createElement("div");
      sheet.className = `pdf-print-page pdf-print-${page.width > page.height ? "landscape" : "portrait"}`;
      sheet.appendChild(image);
      doc.body.appendChild(sheet);
      return image;
    });
    win.addEventListener("afterprint", () => frame.remove(), { once: true });
    void Promise.all(images.map((image) => image.decode())).then(() => {
      win.focus();
      win.print();
    }).catch(() => { frame.remove(); setActionError("تعذر تجهيز الطباعة؛ حاول مجدداً"); });
  };
  return (
    <div
      ref={scroller}
      className="relative min-h-0 w-full flex-1 cursor-grab overflow-auto bg-muted p-2 select-none"
      style={{ touchAction: "pan-x pan-y", ...fullscreenStyle }}
    >
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-xl bg-muted p-2" dir="rtl">
        <FileActions blob={file?.url === url ? file.blob : null} name={filename} pw={pw} onPrint={ready ? print : undefined} compact />
        {file?.url === url && openUrl?.source === file.blob && <a href={openUrl.url} target="_blank" rel="noopener noreferrer" aria-label="فتح في نافذة جديدة" className={btn}><ExternalLink className="h-4 w-4" /></a>}
        <button type="button" aria-label="تصغير" className={btn} onClick={() => zoomAt(zoom - 0.5)}>
          <ZoomOut className="h-4 w-4" />
        </button>
        <button type="button" aria-label="تكبير" className={btn} onClick={() => zoomAt(zoom + 0.5)}>
          <ZoomIn className="h-4 w-4" />
        </button>
        <button type="button" aria-label={fullscreen ? "العودة من ملء الشاشة" : "ملء الشاشة"} title={fullscreen ? "العودة من ملء الشاشة" : "ملء الشاشة"} aria-pressed={fullscreen} className={btn} onClick={toggle}>
          {fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
        </button>
        {fullscreen && <button type="button" aria-label="إغلاق ملء الشاشة" className={btn} onClick={exit}><X className="h-4 w-4" /></button>}
        {autoRotate && (
          <button
            type="button"
            aria-label="عرض أفقي"
            className={btn}
            onClick={() => setRotate((r) => !r)}
          >
            <RotateCw className="h-4 w-4" />
          </button>
        )}
      </div>
      {actionError && <p role="alert" className="p-2 text-sm text-destructive">{actionError}</p>}
      {err ? (
        <p className="p-4 text-center text-sm text-destructive">تعذر عرض التقرير: {err}</p>
      ) : null}
      <div ref={box} style={{ width: `${zoom * 100}%`, marginInline: zoom < 1 ? "auto" : 0 }}>
        {!err && <p className="p-6 text-center text-sm text-muted-foreground">جارٍ تحميل التقرير...</p>}
      </div>
    </div>
  );
}
