import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
export const assistantProductCatalogs = createServerFn({method:"POST"})
  .inputValidator((d)=>z.object({token:z.string().uuid()}).parse(d))
  .handler(async ({data})=>{
    const {supabaseAdmin:db}=await import("./db.server");
    const session=await db.from("assistant_quote_sessions").select("quote_id").eq("id",data.token).single();
    if (session.error || !session.data.quote_id) throw new Error("أكمل عرض السعر أولاً");
    const q=await db.from("quotes").select("items,quote_no,customer_name").eq("id",session.data.quote_id).single();
    if(q.error) throw q.error;
    const {documentSnapshotSchema}=await import("./customer-documents");
    const {reserveDocument,prepareDocument}=await import("./customer-documents.server");
    const snapshot=documentSnapshotSchema.parse({lines:q.data.items,quoteNo:q.data.quote_no,name:q.data.customer_name ?? "عميل ACTES"});
    const row=await reserveDocument(db,"catalogs",snapshot,session.data.quote_id,null);
    await prepareDocument(db,row.code,(await import("@tanstack/react-start/server")).getRequestUrl().origin);
    const file=await db.storage.from("customer-documents").createSignedUrl(row.storage_path,600);
    if(file.error) throw file.error;
    const {documentLink}=await import("./customer-documents");
    return {url:file.data.signedUrl,link:documentLink(row.code)};
  });
export const talkQuote = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        token: z.string().uuid().optional(),
        text: z.string().max(2000).default(""),
        option: z.string().max(100).optional(),
        history: z
          .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(2000) }))
          .max(16)
          .default([]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "no-store");
    const { assistantQuoteTurn } = await import("./assistant-quote.server");
    return assistantQuoteTurn(data.token, data.text, data.option, data.history);
  });
