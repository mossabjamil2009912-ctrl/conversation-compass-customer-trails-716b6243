import type { Line } from "./quote-calculations";
import { documentCategory } from "./customer-documents";
import { paginateQuoteSheets } from "./quote-layout";
import artwork from "./quote-artwork.json";
import arabicAsset from "../../public/fonts/cairo-ar.woff2.local.json";
import latinAsset from "../../public/fonts/cairo-la.woff2.local.json";
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const money = (n: number) =>
  "$ " + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Spec printed verbatim as one continuous line, exactly as stored in the catalog.
const specRow = (s: string) => {
  const i = s.indexOf(":");
  const body = i > 0 && i < 60 ? `<b>${esc(s.slice(0, i + 1))}</b>${esc(s.slice(i + 1))}` : esc(s);
  return `<div class="sl">${body}</div>`;
};

export function quoteBody(
  no: string,
  cust: { name: string; phone: string; city: string },
  lines: Line[],
  notes: string,
  origin?: string,
  hideItemPrices = false,
) {
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const d = new Date();
  const p2 = (n: number) => String(n).padStart(2, "0");
  const date = `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`;
  const h = d.getHours() % 12 || 12;
  const stamp = `${date} ${p2(h)}:${p2(d.getMinutes())} ${d.getHours() >= 12 ? "PM" : "AM"}`;
  const ltr = (s: string) => `<span class="ltr">${esc(s)}</span>`;
  const rows = lines
    .map(
      (l, i) =>
        `<tr class="it" data-category="${esc(documentCategory(l) ?? "")}"><td class="c">${i + 1}</td><td class="nm"><div class="t">${esc(l.name)}</div>${l.specs.length ? `<div class="sp">${l.specs.map(specRow).join("")}</div>` : ""}</td>${hideItemPrices ? `<td class="c">${esc(l.unit ?? "حبة")}</td><td class="c">${l.qty}</td>` : /تركيب/.test(l.name) ? `<td class="c"></td><td class="c"></td><td class="m"></td>` : `<td class="c">${esc(l.unit ?? "حبة")}</td><td class="c">${l.qty}</td><td class="m">${ltr(money(l.price))}</td>`}${hideItemPrices ? "" : `<td class="m">${ltr(money(l.price * l.qty))}</td>`}</tr>`,
    )
    .join("");
  const cableNote = lines.some((l) => /كابل/.test(l.name))
    ? '<div class="notes"><b>ملاحظة:</b> أطوال الكابلات تقديرية، ويُحدد الطول الفعلي حسب مسافة الموقع.</div>'
    : "";
  const css = `.qt{font-family:Cairo,sans-serif;color:#1a1a1a;direction:rtl;width:190mm;margin:0 auto;font-size:14px;line-height:1.6;background:#fff;letter-spacing:0;word-spacing:0}
  .qt .quote-sheet{height:281mm;overflow:visible;break-after:page;display:flow-root}
  .qt .quote-sheet:last-child{break-after:auto}
  .qt *{box-sizing:border-box;letter-spacing:0}
  .qt .ltr{direction:ltr;unicode-bidi:isolate;display:inline-block}
  .qt bdi{unicode-bidi:isolate}
  .qt .hdr{width:100%;height:auto;aspect-ratio:1800/342;display:block;object-fit:contain}
  .qt .info{width:100%;border-collapse:collapse;margin:8px 0 8px;font-size:14px}
  .qt .info td{border:0;padding:2px 4px;vertical-align:middle}
  .qt .info .l{color:#666;width:90px;white-space:nowrap}
  .qt .info .val{font-weight:700}
  .qt .info .gap{width:24px}
  .qt .items{width:100%;border-collapse:collapse;table-layout:fixed}
  .qt .items thead{display:table-header-group;print-color-adjust:exact}
  .qt .items thead tr{background:#ed1c24;print-color-adjust:exact}
  .qt .items th{background:#ed1c24;color:#000;font-weight:700;font-size:12px;border:1px solid #c4161d;padding:6px 2px;text-align:center;overflow-wrap:anywhere;print-color-adjust:exact}
  .qt .items td{border:1px solid #bdbdbd;vertical-align:top;padding:var(--quote-cell-pad,7px) 5px;font-size:13px;overflow-wrap:anywhere}
  .qt .items tr.it:nth-child(even) td{background:#fafafa}
  .qt td.c{text-align:center;font-weight:700}
  .qt td.m{text-align:center;font-weight:700;white-space:normal}
  .qt td.m .ltr{max-width:100%;overflow-wrap:anywhere}
  .qt .t{font-weight:800;font-size:var(--quote-title-size,15px);line-height:var(--quote-leading,1.6);margin-bottom:5px;text-align:right;white-space:normal;word-break:normal;overflow-wrap:normal}
  .qt .sp{font-size:var(--quote-spec-size,11.5px);line-height:var(--quote-leading,1.6);text-align:right;white-space:normal;word-break:normal;overflow-wrap:break-word}
  .qt .sp .sl{padding:var(--quote-spec-pad,1px) 0;border-top:1px dotted #e0e0e0;unicode-bidi:plaintext}
  .qt .sp .sl:first-child{border-top:0}
  .qt .sp b{font-weight:700;color:#222}
  .qt tr{page-break-inside:avoid}
  .qt .tot td{font-weight:800;font-size:14px;padding:7px 4px;border:1px solid #bdbdbd}
  .qt .tot .lbl{background:#f1f1f1;text-align:left}
  .qt .tot td.m{color:#ed1c24;background:#fff}
  .qt .notes{font-size:14px;margin-top:10px;line-height:1.8}
  .qt .notes b{color:#ed1c24}
  .qt .ft{width:100%;border-collapse:collapse;margin-top:18px;border-top:1.5px solid #ed1c24;font-size:11px;color:#444}
  .qt .ft td{padding:6px 4px 0;vertical-align:middle}
  .qt .ft img{height:46px;display:block}`;
  const info = (l: string, v: string) => `<td class="l">${l}</td><td class="val">${v}</td>`;
  const html = `<div class="qt" data-quote-layout="true"><img class="hdr" width="1800" height="342" src="${artwork.header}">
  <table class="info"><tbody>
  <tr>${info("الأخوة:", esc(cust.name || "..........."))}<td class="gap"></td>${info("رقم العرض:", ltr(no))}</tr>
  <tr>${info("الموقع:", esc(cust.city || "—"))}<td class="gap"></td>${info("التاريخ:", ltr(date))}</tr>
  <tr>${info("الموبايل:", cust.phone ? ltr("+" + cust.phone.replace(/^\+/, "")) : "—")}<td class="gap"></td>${info("العملة:", "الدولار الأمريكي")}</tr>
  </tbody></table>
  <table class="items"><colgroup><col style="width:26px"><col><col style="width:48px"><col style="width:48px">${hideItemPrices ? "" : '<col style="width:80px"><col style="width:88px">'}</colgroup>
  <thead><tr><th>م</th><th>الصنف والمواصفات</th><th>الوحدة</th><th>الكمية</th>${hideItemPrices ? "" : "<th>السعر</th><th>الإجمالي</th>"}</tr></thead>
  <tbody>${rows}<tr class="tot"><td colspan="${hideItemPrices ? 3 : 5}" class="lbl">الإجمالي الكلي</td><td class="m">${ltr(money(total))}</td></tr></tbody></table>
  ${cableNote}
  <table class="ft"><tr><td style="width:56px"><img src="${artwork.qr}"></td><td style="text-align:center"><span class="ltr">www.actesgroup.com · info@actesgroup.com</span></td><td style="text-align:left;white-space:nowrap">طبع بواسطة: <span class="ltr">ACTES</span> · <span class="ltr">${stamp}</span></td></tr></table></div>`;
  const layoutScript = `<script>(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images).map(im=>im.complete?Promise.resolve():new Promise(r=>{im.onload=im.onerror=r})));(${paginateQuoteSheets.toString()})(document.querySelector('.qt'));})()</script>`;
  return { css, html: html + layoutScript };
}

export function quoteHtml(
  no: string,
  cust: { name: string; phone: string; city: string },
  lines: Line[],
  notes: string,
) {
  const { css, html } = quoteBody(no, cust, lines, notes);
  return `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(no)}</title><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;800&display=swap" rel="stylesheet"><style>@page{size:A4;margin:8mm 10mm}body{margin:0}${css}</style></head><body>${html}<script>document.fonts.ready.then(()=>setTimeout(()=>print(),300))</script></body></html>`;
}

const toDataUrl = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error("تعذر تحميل صور أو خط عرض السعر؛ اطلب الملف مجدداً");
  const b = await response.blob();
  return await new Promise<string>((r) => {
    const f = new FileReader();
    f.onload = () => r(f.result as string);
    f.readAsDataURL(b);
  });
};
let assetCache: Promise<{ fontCss: string; imgs: Record<string, string> }> | null = null;
// Fonts & images inlined as data URLs so preview and PDF render with identical fonts.
function quoteAssets() {
  if (!assetCache)
    assetCache = (async () => {
      const o = location.origin;
      const [ar, la] = (await Promise.all(
        [
          `${o}${arabicAsset.url}`,
          `${o}${latinAsset.url}`,
        ].map(toDataUrl),
      )) as [string, string];
      const ff = (src: string, range: string) =>
        `@font-face{font-family:Cairo;font-weight:200 1000;font-style:normal;src:url(${src}) format('woff2');unicode-range:${range}}`;
      return {
        fontCss:
          ff(ar, "U+0600-06FF,U+0750-077F,U+08A0-08FF,U+200C-200E,U+FB50-FDFF,U+FE70-FEFC") +
          ff(la, "U+0000-00FF,U+0131,U+0152-0153,U+2000-206F,U+20AC,U+2122,U+2212"),
        imgs: {} as Record<string, string>,
      };
    })().catch((e) => {
      assetCache = null;
      throw e;
    });
  return assetCache!;
}

export async function quoteDoc(
  no: string,
  cust: { name: string; phone: string; city: string },
  lines: Line[],
  notes: string,
) {
  const { css, html } = quoteBody(no, cust, lines, notes);
  const { fontCss, imgs } = await quoteAssets();
  let h = html;
  for (const [u, d] of Object.entries(imgs)) h = h.split(u).join(d);
  return { css: fontCss + css, html: h };
}

export async function quotePdfBase64(
  no: string,
  cust: { name: string; phone: string; city: string },
  lines: Line[],
  notes: string,
) {
  const { css, html } = await quoteDoc(no, cust, lines, notes);
  // Real vector PDF (selectable, sharp text) laid out by the browser — see dom-pdf.ts.
  const { vectorFlowPdf } = await import("@/lib/dom-pdf");
  const bytes = await vectorFlowPdf(
    `<!doctype html><html dir="rtl"><head><meta charset="utf-8"><style>body{margin:0;background:#fff}${css}</style></head><body>${html}</body></html>`,
    { width: 760, root: ".qt", breakAt: ".qt tr", mx: 10, my: 8 },
  );
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
