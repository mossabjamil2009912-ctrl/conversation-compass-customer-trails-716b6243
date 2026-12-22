import { z } from "zod";
import { CATALOG_ORIGIN } from "./catalog-source";
import { remoteList } from "./catalog-remote.server";

/** Streams only public PDFs listed by the approved source. No arbitrary URL or private storage access. */
export async function serveCatalogPdf(request: Request): Promise<Response> {
  const id = z.string().uuid().safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return new Response("معرّف كتالوج غير صالح", { status: 400 });
  try {
    const entry = (await remoteList()).catalogs.find((c) => c.id === id.data);
    if (!entry || entry.media_type !== "pdf") return new Response("الكتالوج غير متاح في المصدر المعتمد", { status: 404 });
    const url = new URL(entry.file_url);
    if (url.origin !== CATALOG_ORIGIN || url.username || url.password ||
      !/^\/(?:catalogs\/[0-9a-f-]{36}\.pdf|__l5e\/assets-v1\/[^?#]+\.pdf)$/i.test(url.pathname))
      return new Response("رابط كتالوج غير مسموح", { status: 400 });
    const source = await fetch(url.href, { redirect: "manual", signal: AbortSignal.timeout(20_000) });
    if (!source.ok || !source.body || !source.headers.get("content-type")?.includes("application/pdf"))
      return new Response("تعذر جلب ملف PDF من مصدر الكتالوجات المعتمد", { status: 502 });
    const limit = 25 * 1024 * 1024;
    if (Number(source.headers.get("content-length") ?? 0) > limit) {
      await source.body.cancel();
      return new Response("الملف يتجاوز حجم العرض المدعوم", { status: 413 });
    }
    let bytes = 0;
    const body = source.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > limit) { controller.error(new Error("Catalog PDF exceeds size limit")); return; }
        controller.enqueue(chunk);
      },
    }));
    return new Response(body, { headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="catalog-${id.data}.pdf"`,
      "cache-control": "public, max-age=300",
      "x-content-type-options": "nosniff",
    } });
  } catch {
    return new Response("تعذر الوصول إلى مصدر الكتالوجات المعتمد؛ حاول مجدداً", { status: 502 });
  }
}