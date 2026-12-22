import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { DOCUMENT_KINDS } from "./customer-documents";
const request = z.object({ token: z.string().uuid(), code: z.string().regex(/^DOC-[A-F0-9]{20}$/) });

export const prepareAssistantDocument = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().uuid(), kind: z.enum(DOCUMENT_KINDS) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin: db } = await import("./db.server");
    const { getRequestUrl, setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "no-store");
    const { prepareAssistantDocumentFile } = await import("./assistant-documents.server");
    return prepareAssistantDocumentFile(db, data.token, data.kind, getRequestUrl().origin);
  });

export const finishAssistantDocument = createServerFn({ method: "POST" })
  .inputValidator((d) => request.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin: db } = await import("./db.server");
    const { ownedAssistantDocument } = await import("./assistant-documents.server");
    await ownedAssistantDocument(db, data.token, data.code);
    const { finishDocument } = await import("./customer-documents.server");
    await finishDocument(db, data.code);
    return { ok: true };
  });

export const downloadAssistantDocument = createServerFn({ method: "POST" })
  .inputValidator((d) => request.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin: db } = await import("./db.server");
    const { ownedAssistantDocument } = await import("./assistant-documents.server");
    const row = await ownedAssistantDocument(db, data.token, data.code);
    if (!row.ready) throw new Error("الملف لم يجهز بعد؛ أعد المحاولة.");
    const file = await db.storage.from("customer-documents").createSignedUrl(row.storage_path, 600);
    if (file.error) throw new Error("تعذر فتح الملف؛ أعد المحاولة دون تغيير عرض السعر.");
    return { url: file.data.signedUrl };
  });