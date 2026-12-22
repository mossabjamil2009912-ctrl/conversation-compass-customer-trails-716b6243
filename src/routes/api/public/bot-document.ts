import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
const Body = z.object({ code:z.string().regex(/^DOC-[A-F0-9]{20}$/),phone:z.string().max(30),inboundId:z.string().min(1).max(200),action:z.enum(["receive","prepare","upload","ready","accepted","failed"]),base64:z.string().max(21*1024*1024).optional(),providerId:z.string().max(200).optional(),error:z.string().max(1000).optional() });
export const Route = createFileRoute("/api/public/bot-document")({server:{handlers:{POST:async ({request}) => {
  const got=Buffer.from(request.headers.get("x-bot-secret") ?? ""),expected=Buffer.from(process.env["BOT_INGEST_SECRET"] ?? "");
  if (!expected.length || got.length!==expected.length || !timingSafeEqual(got,expected)) return new Response("Unauthorized",{status:401});
  if (Number(request.headers.get("content-length") ?? 0)>22*1024*1024) return new Response("Too large",{status:413});
  try {
    const raw=await request.text();
    if (raw.length>22*1024*1024) return new Response("Too large",{status:413});
    const input=Body.parse(JSON.parse(raw));
    const {supabaseAdmin:db}=await import("@/lib/db.server");
    const { readDocument,prepareDocument,uploadDocument,documentBotAction }=await import("@/lib/customer-documents.server");
    if (input.action==="prepare" || input.action==="upload") {
      const row=await readDocument(db,input.code);
      const {normalizeYemeniPhone}=await import("@/lib/study-sms");
      if (row.recipient!==normalizeYemeniPhone(input.phone) || row.inbound_id!==input.inboundId || row.status!=="queued") throw new Error("طلب غير صالح");
      if (input.action==="upload") {
        if (!input.base64) throw new Error("الملف غير موجود");
        await uploadDocument(db,input.code,input.base64);
        return Response.json({ready:true},{headers:{"Cache-Control":"no-store"}});
      }
      return Response.json(await prepareDocument(db,input.code,new URL(request.url).origin),{headers:{"Cache-Control":"no-store"}});
    }
    return Response.json(await documentBotAction(db,{...input,action:input.action}),{headers:{"Cache-Control":"no-store"}});
  } catch(error) {
    console.error("Document request failed",error instanceof Error?error.message:"Unknown");
    return Response.json({error:"تعذر تنفيذ طلب الملف؛ يرجى المحاولة مجدداً أو التواصل مع الفريق."},{status:400,headers:{"Cache-Control":"no-store"}});
  }
}}}});
