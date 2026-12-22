import { documentSnapshotSchema } from "./customer-documents";
import type { DocumentKind } from "./customer-documents";
import { reserveDocument, prepareDocument, readDocument } from "./customer-documents.server";
type Db = (typeof import("./db.server"))["supabaseAdmin"];

/** The unguessable assistant session token is the existing conversation capability. */
export async function assistantDocumentQuote(db: Db, token: string) {
  const session = await db.from("assistant_quote_sessions").select("quote_id,state").eq("id", token).single();
  if (session.error || !session.data.quote_id) throw new Error("أكمل عرض السعر أولاً حتى أجهز الملف لمنظومتك نفسها.");
  return session.data;
}

export async function prepareAssistantDocumentFile(db: Db, token: string, kind: DocumentKind, origin: string) {
  const session = await assistantDocumentQuote(db, token);
  const q = await db.from("quotes").select("items,quote_no,customer_name,notes").eq("id", session.quote_id!).single();
  if (q.error) throw new Error("تعذر قراءة عرض السعر؛ أعد طلب الملف دون تغيير إجاباتك.");
  const { customerQuote, quoteStateSchema } = await import("./customer-quote-engine");
  const { loadCustomerQuoteContext } = await import("./customer-quote.server");
  const result = customerQuote({ state: quoteStateSchema.parse(session.state), action: "refresh" }, await loadCustomerQuoteContext());
  const snapshot = documentSnapshotSchema.parse({ lines: q.data.items, quoteNo: q.data.quote_no, name: q.data.customer_name || "عميل ACTES", notes: q.data.notes ?? "", daily: result.daily });
  const row = await reserveDocument(db, kind, snapshot, session.quote_id, null);
  return { ...await prepareDocument(db, row.code, origin), quoteNo: snapshot.quoteNo };
}

export async function ownedAssistantDocument(db: Db, token: string, code: string) {
  const session = await assistantDocumentQuote(db, token);
  const row = await readDocument(db, code);
  if (row.quote_id !== session.quote_id) throw new Error("هذا الملف لا يخص المنظومة الحالية.");
  return row;
}