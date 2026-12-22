import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { DOCUMENT_KINDS } from "./customer-documents";
const codeSchema = z.string().regex(/^DOC-[A-F0-9]{20}$/);
export const prepareCustomerDocument = createServerFn({ method:"POST" })
  .inputValidator((d) => z.object({ pw:z.string().max(200),quoteId:z.string().uuid(),kind:z.enum(DOCUMENT_KINDS),daily:z.number().nonnegative().nullable(),loads:z.array(z.number().nonnegative()).length(24).nullable() }).parse(d))
  .handler(async ({data}) => {
    const { ownedQuote } = await import("./customer-documents.server");
    const access = await ownedQuote(data.pw,data.quoteId);
    const { supabaseAdmin:db } = await import("./db.server");
    const q = await db.from("quotes").select("items,quote_no,customer_name,phone,city,notes").eq("id",data.quoteId).single();
    if (q.error) throw q.error;
    const { documentSnapshotSchema } = await import("./customer-documents");
    const snapshot = documentSnapshotSchema.parse({ lines:q.data.items,name:q.data.customer_name ?? "عميل ACTES",phone:q.data.phone ?? "",city:q.data.city ?? "",notes:q.data.notes ?? "",quoteNo:q.data.quote_no,daily:data.daily,loads:data.loads });
    const { reserveDocument,prepareDocument } = await import("./customer-documents.server");
    const row = await reserveDocument(db,data.kind,snapshot,data.quoteId,access.session?.data.phone ?? null);
    const result = await prepareDocument(db,row.code,(await import("@tanstack/react-start/server")).getRequestUrl().origin);
    return { ...result,status:row.status,quoteNo:snapshot.quoteNo };
  });
export const finishCustomerDocument = createServerFn({method:"POST"})
  .inputValidator((d) => z.object({pw:z.string().max(200),code:codeSchema}).parse(d))
  .handler(async ({data}) => {
    const { supabaseAdmin:db } = await import("./db.server");
    const { readDocument,finishDocument } = await import("./customer-documents.server");
    const row = await readDocument(db,data.code);
    if (!row.quote_id) throw new Error("الطلب غير متاح من هذا المسار");
    const { ownedQuote } = await import("./customer-documents.server");
    await ownedQuote(data.pw,row.quote_id);
    await finishDocument(db,data.code);
    return {ok:true};
  });
export const downloadCustomerDocument = createServerFn({method:"POST"})
  .inputValidator((d) => z.object({pw:z.string().max(200),code:codeSchema}).parse(d))
  .handler(async ({data}) => {
    const { supabaseAdmin:db } = await import("./db.server");
    const { readDocument } = await import("./customer-documents.server");
    const row = await readDocument(db,data.code);
    if (!row.quote_id || !row.ready) throw new Error("الملف غير جاهز");
    const { ownedQuote } = await import("./customer-documents.server");
    await ownedQuote(data.pw,row.quote_id);
    const {documentFilename} = await import("./customer-documents");
    const signed = await db.storage.from("customer-documents").createSignedUrl(row.storage_path,600,{download:documentFilename(row.kind as (typeof DOCUMENT_KINDS)[number])});
    if (signed.error) throw signed.error;
    return {url:signed.data.signedUrl};
  });
