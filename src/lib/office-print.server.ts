import { N8N_URL } from "./server-url-rules";

/** User-approved standalone office webhook, not an n8n API/connector call. */
export async function officePrintFetch(body: FormData): Promise<Response> {
  const secret = process.env["BOT_INGEST_SECRET"];
  if (!secret) throw new Error("لم يكتمل ربط طابعة المكتب");
  let response: Response;
  try {
    response = await fetch(`${N8N_URL}/webhook/actes-office-print`, {
      method: "POST",
      headers: { "x-bot-secret": secret },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(60000),
    });
  } catch {
    throw new Error("تعذر الاتصال بخادم طابعة المكتب؛ لم يتم تأكيد الإرسال. تحقق من سجل الطباعة قبل إعادة المحاولة");
  }
  if (response.status >= 300 && response.status < 400) {
    throw new Error("رفض خادم طابعة المكتب الطلب بتحويله إلى عنوان آخر؛ لم يتم تأكيد الإرسال. تحقق من سجل الطباعة قبل إعادة المحاولة");
  }
  return response;
}